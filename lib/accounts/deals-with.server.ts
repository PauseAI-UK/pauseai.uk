import "server-only";
import { heldSql, type Permission } from "./permissions";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from "@/lib/email/notification-kinds";
import { canDealWith, categoriesFor } from "./deals-with";

// Who deals with each category of notification (deals_with), on All for it
// on Your account, and who asked not to be emailed about each
// (not_emailed). Every notification in a category someone deals with is
// theirs (lib/email/notify.server.ts). A person, or an admin, sets what they
// deal with, logged as a permission is, and whether they're emailed about
// each. Someone always deals with each category: a change that
// would leave one with nobody, by what someone deals with, their
// permissions or their account's removal, is refused (leavesNobody).

/** Who deals with each category, by address. */
export async function whoDealsWith(): Promise<Record<NotificationCategory, string[]>> {
  const rows = await query<{ email: string; category: NotificationCategory }>(
    "SELECT email, category FROM deals_with ORDER BY email",
  );
  return Object.fromEntries(
    NOTIFICATION_CATEGORIES.map((category) => [
      category,
      rows.filter((row) => row.category === category).map((row) => row.email),
    ]),
  ) as Record<NotificationCategory, string[]>;
}

/** What `email` deals with, in the categories' order, in `db`. */
async function dealsWithOf(email: string, db: Queryable): Promise<NotificationCategory[]> {
  const rows = await query<{ category: NotificationCategory }>(
    "SELECT category FROM deals_with WHERE email = $1",
    [email],
    db,
  );
  return NOTIFICATION_CATEGORIES.filter((category) => rows.some((row) => row.category === category));
}

/**
 * Whether `email` keeping only the categories `keeps` says, of those they
 * deal with, would leave one with nobody dealing with it, in `db`. Locks who
 * deals with what till `db`'s transaction ends, so two changes at once can't
 * each leave the other last.
 */
export async function leavesNobody(
  email: string,
  keeps: (category: NotificationCategory) => boolean,
  db: Queryable,
): Promise<boolean> {
  await query("LOCK TABLE deals_with IN SHARE ROW EXCLUSIVE MODE", [], db);
  const lost = (await dealsWithOf(email, db)).filter((category) => !keeps(category));
  const others = await query<{ category: NotificationCategory }>(
    "SELECT DISTINCT category FROM deals_with WHERE email <> $1 AND category = ANY($2::text[])",
    [email, lost],
    db,
  );
  return lost.some((category) => !others.some((row) => row.category === category));
}

/** Replaces what `email` deals with by `to`, logging the change as `by`, in `db`. */
async function replace(
  email: string,
  from: NotificationCategory[],
  to: NotificationCategory[],
  by: string,
  db: Queryable,
): Promise<void> {
  await query("DELETE FROM deals_with WHERE email = $1 AND category <> ALL($2::text[])", [email, to], db);
  await query(
    "INSERT INTO deals_with (email, category) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
    [email, to],
    db,
  );
  await logChange(by, "set deals with", { email, from, to }, db);
}

/**
 * Sets what `email` deals with to exactly `categories`, as `by`, logging
 * the change, and, given `emailed`, which of the categories their
 * permissions allow they're emailed about: those, and not the rest. Says
 * "gone" for an account removed since the page loaded, and "last" for a
 * change that would leave a category with nobody dealing with it, which it
 * doesn't make, nor the change to what's emailed.
 * Throws on a category their permissions don't let them deal with, as the
 * form offers none.
 */
export async function setDealsWith(
  email: string,
  categories: NotificationCategory[],
  by: string,
  emailed?: NotificationCategory[],
): Promise<"changed" | "unchanged" | "gone" | "last"> {
  const address = email.trim().toLowerCase();
  return transaction(async (db) => {
    const [account] = await query<{ permissions: Permission[] }>(
      `SELECT ${heldSql("permissions")} AS permissions FROM staff_accounts WHERE email = $1 FOR UPDATE`,
      [address],
      db,
    );
    if (!account) return "gone";
    const refused = categories.find((category) => !canDealWith(category, account.permissions));
    if (refused) throw new Error(`${address} can't deal with ${refused}`);
    const to = NOTIFICATION_CATEGORIES.filter((category) => categories.includes(category));
    if (await leavesNobody(address, (category) => to.includes(category), db)) return "last";
    if (emailed) {
      const quiet = categoriesFor(account.permissions).filter((category) => !emailed.includes(category));
      await replaceNotEmailed(address, quiet, db);
    }
    const from = await dealsWithOf(address, db);
    if (from.join() === to.join()) return "unchanged";
    await replace(address, from, to, by, db);
    return "changed";
  });
}

/**
 * Takes from `email` the categories `permissions` no longer let them deal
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
  const to = from.filter((category) => canDealWith(category, permissions));
  if (to.length < from.length) await replace(email, from, to, by, db);
}

/** The categories `email` asked not to be emailed about, in their order. */
export async function notEmailedOf(email: string): Promise<NotificationCategory[]> {
  const rows = await query<{ category: NotificationCategory }>("SELECT category FROM not_emailed WHERE email = $1", [
    email.toLowerCase(),
  ]);
  return NOTIFICATION_CATEGORIES.filter((category) => rows.some((row) => row.category === category));
}

/** Sets the categories `address` isn't emailed about to exactly `categories`, in `db`. */
async function replaceNotEmailed(address: string, categories: NotificationCategory[], db: Queryable): Promise<void> {
  await query("DELETE FROM not_emailed WHERE email = $1 AND category <> ALL($2::text[])", [address, categories], db);
  await query(
    "INSERT INTO not_emailed (email, category) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING",
    [address, categories],
    db,
  );
}

/** Sets the categories `email` isn't emailed about to exactly `categories`. */
export async function setNotEmailed(email: string, categories: NotificationCategory[]): Promise<void> {
  await transaction((db) => replaceNotEmailed(email.toLowerCase(), categories, db));
}

/** What someone's Notifications card shows: what they deal with, who else does, and what's emailed to them. */
export type NotificationChoices = {
  /** The categories their permissions let them deal with. */
  allowed: NotificationCategory[];
  dealsWith: NotificationCategory[];
  /** Everyone else who deals with each category. */
  others: Record<NotificationCategory, string[]>;
  /** The categories they asked not to be emailed about. */
  notEmailed: NotificationCategory[];
};

/** What `email`, with `permissions`, deals with, who else deals with each category, and what's emailed to them. */
export async function notificationChoices(email: string, permissions: Permission[]): Promise<NotificationChoices> {
  const [who, notEmailed] = await Promise.all([whoDealsWith(), notEmailedOf(email)]);
  const address = email.toLowerCase();
  return {
    allowed: categoriesFor(permissions),
    dealsWith: NOTIFICATION_CATEGORIES.filter((category) => who[category].includes(address)),
    others: Object.fromEntries(
      NOTIFICATION_CATEGORIES.map((category) => [category, who[category].filter((one) => one !== address)]),
    ) as Record<NotificationCategory, string[]>,
    notEmailed,
  };
}
