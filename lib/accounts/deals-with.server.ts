import "server-only";
import { heldSql, type Permission } from "./permissions";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { NOTIFICATION_PARTS, type NotificationPartId } from "@/lib/email/notification-kinds";
import { canOpen } from "@/lib/staff-sections";
import { notificationPartsFor } from "./deals-with";

// Who chose All for each part of the staff site with notifications
// (deals_with), on Your account, and who asked not to be emailed about each
// (not_emailed). Every notification in a part someone chose All for is
// theirs (lib/email/notify.server.ts). A person, or an admin, sets what they
// deal with, logged as a permission is, and whether they're emailed about
// each. Someone always deals with each part: a change that would leave one
// with nobody, by what someone deals with, their permissions or their
// account's removal, is refused (leavesNobody).

/** Who deals with each part, by address. */
export async function whoDealsWith(): Promise<Record<NotificationPartId, string[]>> {
  const rows = await query<{ email: string; part: NotificationPartId }>(
    "SELECT email, part FROM deals_with ORDER BY email",
  );
  return Object.fromEntries(
    NOTIFICATION_PARTS.map((part) => [part, rows.filter((row) => row.part === part).map((row) => row.email)]),
  ) as Record<NotificationPartId, string[]>;
}

/** What `email` deals with, in the parts' order, in `db`. */
async function dealsWithOf(email: string, db: Queryable): Promise<NotificationPartId[]> {
  const rows = await query<{ part: NotificationPartId }>("SELECT part FROM deals_with WHERE email = $1", [email], db);
  return NOTIFICATION_PARTS.filter((part) => rows.some((row) => row.part === part));
}

/**
 * Whether `email` keeping only the parts `keeps` says, of those they
 * deal with, would leave one with nobody dealing with it, in `db`. Locks who
 * deals with what till `db`'s transaction ends, so two changes at once can't
 * each leave the other last.
 */
export async function leavesNobody(
  email: string,
  keeps: (part: NotificationPartId) => boolean,
  db: Queryable,
): Promise<boolean> {
  await query("LOCK TABLE deals_with IN SHARE ROW EXCLUSIVE MODE", [], db);
  const lost = (await dealsWithOf(email, db)).filter((part) => !keeps(part));
  const others = await query<{ part: NotificationPartId }>(
    "SELECT DISTINCT part FROM deals_with WHERE email <> $1 AND part = ANY($2::text[])",
    [email, lost],
    db,
  );
  return lost.some((part) => !others.some((row) => row.part === part));
}

/** Replaces what `email` deals with by `to`, logging the change as `by`, in `db`. */
async function replace(
  email: string,
  from: NotificationPartId[],
  to: NotificationPartId[],
  by: string,
  db: Queryable,
): Promise<void> {
  await query("DELETE FROM deals_with WHERE email = $1 AND part <> ALL($2::text[])", [email, to], db);
  await query(
    "INSERT INTO deals_with (email, part) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
    [email, to],
    db,
  );
  await logChange(by, "set deals with", { email, from, to }, db);
}

/**
 * Sets what `email` deals with to exactly `parts`, as `by`, logging
 * the change, and, given `emailed`, which of the parts their
 * permissions allow they're emailed about: those, and not the rest. Says
 * "gone" for an account removed since the page loaded, and "last" for a
 * change that would leave a part with nobody dealing with it, which it
 * doesn't make, nor the change to what's emailed.
 * Throws on a part their permissions don't let them deal with, as the
 * form offers none.
 */
export async function setDealsWith(
  email: string,
  parts: NotificationPartId[],
  by: string,
  emailed?: NotificationPartId[],
): Promise<"changed" | "unchanged" | "gone" | "last"> {
  const address = email.trim().toLowerCase();
  return transaction(async (db) => {
    const [account] = await query<{ permissions: Permission[] }>(
      `SELECT ${heldSql("permissions")} AS permissions FROM staff_accounts WHERE email = $1 FOR UPDATE`,
      [address],
      db,
    );
    if (!account) return "gone";
    const refused = parts.find((part) => !canOpen(account.permissions, part));
    if (refused) throw new Error(`${address} can't deal with ${refused}`);
    const to = NOTIFICATION_PARTS.filter((part) => parts.includes(part));
    if (await leavesNobody(address, (part) => to.includes(part), db)) return "last";
    if (emailed) {
      const quiet = notificationPartsFor(account.permissions).filter((part) => !emailed.includes(part));
      await replaceNotEmailed(address, quiet, db);
    }
    const from = await dealsWithOf(address, db);
    if (from.join() === to.join()) return "unchanged";
    await replace(address, from, to, by, db);
    return "changed";
  });
}

/**
 * Takes from `email` the parts `permissions` no longer let them deal
 * with, as `by`, in `db`, logging it if there were any: called as their
 * permissions change.
 */
export async function keepDealsWithin(
  email: string,
  permissions: Permission[],
  by: string,
  db: Queryable,
): Promise<void> {
  const from = await dealsWithOf(email, db);
  const to = from.filter((part) => canOpen(permissions, part));
  if (to.length < from.length) await replace(email, from, to, by, db);
}

/** The parts `email` asked not to be emailed about, in their order. */
export async function notEmailedOf(email: string): Promise<NotificationPartId[]> {
  const rows = await query<{ part: NotificationPartId }>("SELECT part FROM not_emailed WHERE email = $1", [
    email.toLowerCase(),
  ]);
  return NOTIFICATION_PARTS.filter((part) => rows.some((row) => row.part === part));
}

/** Sets the parts `address` isn't emailed about to exactly `parts`, in `db`. */
async function replaceNotEmailed(address: string, parts: NotificationPartId[], db: Queryable): Promise<void> {
  await query("DELETE FROM not_emailed WHERE email = $1 AND part <> ALL($2::text[])", [address, parts], db);
  await query(
    "INSERT INTO not_emailed (email, part) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
    [address, parts],
    db,
  );
}

/** Sets the parts `email` isn't emailed about to exactly `parts`. */
export async function setNotEmailed(email: string, parts: NotificationPartId[]): Promise<void> {
  await transaction((db) => replaceNotEmailed(email.toLowerCase(), parts, db));
}

/** What someone's Notifications card shows: what they deal with, who else does, and what's emailed to them. */
export type NotificationChoices = {
  /** The parts their permissions let them deal with. */
  allowed: NotificationPartId[];
  dealsWith: NotificationPartId[];
  /** Everyone else who deals with each part. */
  others: Record<NotificationPartId, string[]>;
  /** The parts they asked not to be emailed about. */
  notEmailed: NotificationPartId[];
};

/** What `email`, with `permissions`, deals with, who else deals with each part, and what's emailed to them. */
export async function notificationChoices(email: string, permissions: Permission[]): Promise<NotificationChoices> {
  const [who, notEmailed] = await Promise.all([whoDealsWith(), notEmailedOf(email)]);
  const address = email.toLowerCase();
  return {
    allowed: notificationPartsFor(permissions),
    dealsWith: NOTIFICATION_PARTS.filter((part) => who[part].includes(address)),
    others: Object.fromEntries(
      NOTIFICATION_PARTS.map((part) => [part, who[part].filter((one) => one !== address)]),
    ) as Record<NotificationPartId, string[]>,
    notEmailed,
  };
}
