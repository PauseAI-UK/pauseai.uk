import "server-only";
import type { Permission } from "./permissions";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { NOTIFICATION_PARTS, type NotificationPartId } from "@/lib/email/notification-kinds";
import { permissionsAt } from "@/lib/organisations";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { type StaffSectionId } from "@/lib/staff-sections";
import {
  counts,
  DEALS_WITH,
  type DealsWith,
  notificationPartsFor,
  notificationSectionsFor,
  offeredFor,
  onAllFor,
} from "./deals-with";

// Who chose All for each part of the staff site with notifications, or for
// a whole section of them (deals_with), on Your account, and who asked not
// to be emailed about each part (not_emailed). Every notification in a part
// someone is on All for is theirs (lib/email/notify.server.ts), while their
// choice counts (lib/accounts/deals-with.ts). A person, or an admin, sets
// what they deal with, logged as a permission is, and whether they're
// emailed about each. Someone always deals with each part: a change that
// would leave one with nobody, by what someone deals with, what they can
// open or their account's removal, is refused (leavesNobody).

/** One account, as leavesNobody() and the others on All weigh it. */
type Dealer = { email: string; permissions: Permission[]; dealsWith: DealsWith[] };

/**
 * Every account here, with what it can open, of the parts the organisation
 * has (permissionsAt()), and its choices of All, in `db`.
 */
async function dealers(db?: Queryable): Promise<Dealer[]> {
  const organisation = await currentOrganisation();
  const rows = await query<Dealer>(
    `SELECT p.email, p.permissions,
       coalesce((SELECT array_agg(d.part) FROM deals_with d WHERE d.email = p.email), '{}') AS "dealsWith"
     FROM staff_permissions p ORDER BY p.email`,
    [],
    db,
  );
  return rows.map((row) => ({ ...row, permissions: permissionsAt(organisation, row.permissions) }));
}

/** Who is on All for each part, by address. */
export async function whoDealsWith(db?: Queryable): Promise<Record<NotificationPartId, string[]>> {
  const everyone = await dealers(db);
  return Object.fromEntries(
    NOTIFICATION_PARTS.map((part) => [
      part,
      everyone.filter((one) => onAllFor(one.permissions, one.dealsWith, part)).map((one) => one.email),
    ]),
  ) as Record<NotificationPartId, string[]>;
}

/** What `email` chose All for, in DEALS_WITH's order, in `db`. */
async function dealsWithOf(email: string, db: Queryable): Promise<DealsWith[]> {
  const rows = await query<{ part: DealsWith }>("SELECT part FROM deals_with WHERE email = $1", [email], db);
  return DEALS_WITH.filter((choice) => rows.some((row) => row.part === choice));
}

/**
 * Locks who deals with what, and what each can open, till `db`'s
 * transaction ends, so two changes at once can't each leave the other last
 * (leavesNobody()). First in the transaction, before it locks or writes any
 * row of either table: a page load updates the row of whoever it sees, so a
 * change holding that row while it waited for this lock would wait on the
 * page load as the page load waited on it.
 */
export async function lockDealers(db: Queryable): Promise<void> {
  await query("LOCK TABLE deals_with, staff_permissions IN SHARE ROW EXCLUSIVE MODE", [], db);
}

/**
 * Whether changing `email`'s account as `change` says, what it can open or
 * what it chose All for, or removing it (null), would leave a part they're
 * on All for with nobody else on All for it, in `db`, whose transaction has
 * locked them first (lockDealers()).
 */
export async function leavesNobody(
  email: string,
  change: Partial<Omit<Dealer, "email">> | null,
  db: Queryable,
): Promise<boolean> {
  const everyone = await dealers(db);
  const before = everyone.find((one) => one.email === email);
  if (!before) return false;
  const after = change && { ...before, ...change };
  const others = everyone.filter((one) => one.email !== email);
  return NOTIFICATION_PARTS.some(
    (part) =>
      onAllFor(before.permissions, before.dealsWith, part) &&
      !(after && onAllFor(after.permissions, after.dealsWith, part)) &&
      !others.some((one) => onAllFor(one.permissions, one.dealsWith, part)),
  );
}

/** Replaces what `email` deals with by `to`, logging the change as `by`, in `db`. */
async function replace(email: string, from: DealsWith[], to: DealsWith[], by: string, db: Queryable): Promise<void> {
  await query("DELETE FROM deals_with WHERE email = $1 AND part <> ALL($2::text[])", [email, to], db);
  await query(
    "INSERT INTO deals_with (email, part) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
    [email, to],
    db,
  );
  await logChange(by, "set deals with", { email, from, to }, db);
}

/**
 * Sets what `email` chose All for, of what they're offered, to exactly
 * `choices`, as `by`, logging the change, and, given `emailed`, which of
 * the parts they can open they're emailed about: those, and not the rest.
 * What they aren't offered, as its tick has gone, is kept as it is. Says
 * "gone" for an account removed since the page loaded, and "last" for a
 * change that would leave a part with nobody dealing with it, which it
 * doesn't make, nor the change to what's emailed.
 * Throws on a choice they aren't offered, as the form offers none.
 */
export async function setDealsWith(
  email: string,
  choices: DealsWith[],
  by: string,
  emailed?: NotificationPartId[],
): Promise<"changed" | "unchanged" | "gone" | "last"> {
  const address = email.trim().toLowerCase();
  return transaction(async (db) => {
    await lockDealers(db);
    const [account] = await query<{ permissions: Permission[] }>(
      "SELECT permissions FROM staff_permissions WHERE email = $1 FOR UPDATE",
      [address],
      db,
    );
    if (!account) return "gone";
    const permissions = permissionsAt(await currentOrganisation(), account.permissions);
    const offered = offeredFor(permissions);
    const refused = choices.find((choice) => !offered.includes(choice));
    if (refused) throw new Error(`${address} can't deal with ${refused}`);
    const from = await dealsWithOf(address, db);
    const to = DEALS_WITH.filter(
      (choice) => choices.includes(choice) || (from.includes(choice) && !offered.includes(choice)),
    );
    if (await leavesNobody(address, { dealsWith: to }, db)) return "last";
    if (emailed) {
      const parts = notificationPartsFor(permissions);
      await replaceNotEmailed(
        address,
        parts.filter((part) => !emailed.includes(part)),
        parts,
        db,
      );
    }
    if (from.join() === to.join()) return "unchanged";
    await replace(address, from, to, by, db);
    return "changed";
  });
}

/** The parts `email` asked not to be emailed about, in their order. */
export async function notEmailedOf(email: string): Promise<NotificationPartId[]> {
  const rows = await query<{ part: NotificationPartId }>("SELECT part FROM not_emailed WHERE email = $1", [
    email.toLowerCase(),
  ]);
  return NOTIFICATION_PARTS.filter((part) => rows.some((row) => row.part === part));
}

/** Sets which of `within` `address` isn't emailed about to exactly `parts`, keeping the rest, in `db`. */
async function replaceNotEmailed(
  address: string,
  parts: NotificationPartId[],
  within: readonly NotificationPartId[],
  db: Queryable,
): Promise<void> {
  await query(
    "DELETE FROM not_emailed WHERE email = $1 AND part = ANY($3::text[]) AND part <> ALL($2::text[])",
    [address, parts, within],
    db,
  );
  await query(
    "INSERT INTO not_emailed (email, part) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
    [address, parts],
    db,
  );
}

/** Sets the parts `email` isn't emailed about to exactly `parts`. */
export async function setNotEmailed(email: string, parts: NotificationPartId[]): Promise<void> {
  await transaction((db) => replaceNotEmailed(email.toLowerCase(), parts, NOTIFICATION_PARTS, db));
}

/** What someone's Notifications card shows: what they deal with, who else does, and what's emailed to them. */
export type NotificationChoices = {
  /** The parts with notifications they can open, each a row. */
  allowed: NotificationPartId[];
  /** The sections they can open as a whole, each with an All on its heading. */
  sections: StaffSectionId[];
  /** What they chose All for, of what they're offered. */
  dealsWith: DealsWith[];
  /** Everyone else on All for each part. */
  others: Record<NotificationPartId, string[]>;
  /** The parts they asked not to be emailed about. */
  notEmailed: NotificationPartId[];
};

/**
 * What `email`, with `ticked` for them, deals with, of the parts the organisation has, who else deals with each
 * part, and what's emailed to them.
 */
export async function notificationChoices(email: string, ticked: Permission[]): Promise<NotificationChoices> {
  const address = email.toLowerCase();
  const permissions = permissionsAt(await currentOrganisation(), ticked);
  const [who, notEmailed, chosen] = await Promise.all([
    whoDealsWith(),
    notEmailedOf(address),
    query<{ part: DealsWith }>("SELECT part FROM deals_with WHERE email = $1", [address]),
  ]);
  return {
    allowed: notificationPartsFor(permissions),
    sections: notificationSectionsFor(permissions),
    dealsWith: DEALS_WITH.filter((choice) => counts(permissions, choice) && chosen.some((row) => row.part === choice)),
    others: Object.fromEntries(
      NOTIFICATION_PARTS.map((part) => [part, who[part].filter((one) => one !== address)]),
    ) as Record<NotificationPartId, string[]>,
    notEmailed,
  };
}
