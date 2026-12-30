import "server-only";
import type { AccountSort } from "./list-search";
import { ADDED_BY_LOGIN, isStaffEmail, kept, type Permission } from "./permissions";
import type { SortSpec } from "@/lib/staff-sort";
import { logChange } from "@/lib/server/audit.server";
import { leavesNobody, lockDealers } from "./deals-with.server";
import { counts, DEALS_WITH, type DealsWith } from "./deals-with";
import { ADMIN_PART, canOpenSql, isAdmin } from "@/lib/staff-sections";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { ORGANISATIONS } from "@/lib/organisations";
import { currentOrganisation, inOrganisation } from "@/lib/server/organisation.server";

// Who uses the staff pages (staff_accounts, the same person at every
// organisation), and what each can open at this organisation
// (staff_permissions, one row for each organisation they work in): read on
// every request by requireStaff(), kept by admins on /staff/admin/accounts,
// each change in the audit log. Any pauseai.uk address can log in, and gets
// an account, and a row here with the organisation's newStaff ticked, the
// first time it does here, so the mailbox decides who can log in. An admin
// is whoever can open Staff accounts (ADMIN_PART) here.

export type StaffAccount = {
  email: string;
  /** Their name, from their Google account, kept each time they log in with it; none until then. */
  name: string | null;
  permissions: Permission[];
  /** The admin who added it, or ADDED_BY_LOGIN. */
  addedBy: string;
  addedAt: Date;
  lastLoginAt: Date | null;
  lastSeenAt: Date | null;
  /** Sessions not yet expired. */
  sessions: number;
  /**
   * When its Gmail was connected, or null if it isn't. One Google stops
   * accepting is disconnected as soon as the site next uses it, so a Gmail
   * still connected was working when last used.
   */
  gmailConnectedAt: Date | null;
  /** The sections and parts it's on All for, in the sidebar's order: only choices that count. */
  dealsWith: DealsWith[];
};

/** The account for `email`, if it has one here. */
export async function accountOf(email: string): Promise<{ permissions: Permission[] } | undefined> {
  const [row] = await query<{ permissions: Permission[] }>(
    "SELECT permissions FROM staff_permissions WHERE email = $1",
    [email.trim().toLowerCase()],
  );
  return row;
}

/**
 * Gives `email` an account here, with the organisation's newStaff ticked,
 * if it has none, as `by`, logging it. Returns whether it added one.
 */
async function addAccount(email: string, by: string, db: Queryable): Promise<boolean> {
  const [address, to] = normalise(email, (await currentOrganisation()).newStaff);
  await query(
    "INSERT INTO staff_accounts (email, added_by) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING",
    [address, by],
    db,
  );
  const added = await query(
    `INSERT INTO staff_permissions (email, permissions) VALUES ($1, $2)
     ON CONFLICT (email, org_id) DO NOTHING RETURNING email`,
    [address, to],
    db,
  );
  if (added.length)
    await logChange(by === ADDED_BY_LOGIN ? address : by, "add staff account", { email: address, to }, db);
  return added.length > 0;
}

/** Gives `email` an account here if it has none, as on its first login, logging it as added by its own login. */
export async function accountOnLogin(email: string): Promise<void> {
  await transaction((db) => addAccount(email, ADDED_BY_LOGIN, db));
}

/**
 * Add staff: gives `email` an account here with the organisation's
 * newStaff ticked, as `by`, for them to tick more on its page. Refuses an
 * address not at one of its staff domains; one with an account here already
 * is left as it is.
 */
export async function addStaffAccount(email: string, by: string): Promise<"changed" | "unchanged" | "not-pauseai"> {
  const [address] = normalise(email, []);
  if (!isStaffEmail(address, (await currentOrganisation()).staffDomains)) return "not-pauseai";
  return (await transaction((db) => addAccount(address, by, db))) ? "changed" : "unchanged";
}

/** Each sort's column in the query. */
const SORT_COLUMNS: Record<AccountSort, string> = {
  email: "a.email",
  lastSeen: "p.last_seen_at",
};

/** An account's columns, its sessions open and what it deals with, for a query of the accounts here (`a`) to add to. */
const ACCOUNT_SELECT = `SELECT a.email, a.name, p.permissions, a.added_by AS "addedBy", a.added_at AS "addedAt",
       p.last_login_at AS "lastLoginAt", p.last_seen_at AS "lastSeenAt", coalesce(s.sessions, 0) AS sessions,
       g.connected_at AS "gmailConnectedAt",
       coalesce((SELECT array_agg(d.part ORDER BY array_position($1::text[], d.part))
                 FROM deals_with d WHERE d.email = a.email), '{}') AS "dealsWith"
     FROM staff_accounts a
     JOIN staff_permissions p ON p.email = a.email
     LEFT JOIN gmail_connections g ON g.email = a.email
     LEFT JOIN (SELECT lower(email) AS email, count(*)::int AS sessions FROM staff_sessions
                WHERE expires_at > now() GROUP BY lower(email)) s ON s.email = a.email`;

/** Every account here, by address unless asked otherwise, with when it last logged in and was seen, and its sessions open. */
export async function listStaffAccounts(
  sort: SortSpec<AccountSort> = { key: "email", dir: "asc" },
): Promise<StaffAccount[]> {
  const accounts = await query<StaffAccount>(
    `${ACCOUNT_SELECT}
     ORDER BY ${SORT_COLUMNS[sort.key]} ${sort.dir === "asc" ? "ASC" : "DESC"} NULLS LAST, a.email`,
    [DEALS_WITH],
  );
  return accounts.map(counting);
}

/** `account` with only the choices of All that count, as the page shows them. */
const counting = (account: StaffAccount): StaffAccount => ({
  ...account,
  dealsWith: account.dealsWith.filter((choice) => counts(account.permissions, choice)),
});

/** The account of `email`, as the list has it, if it has one here. */
export async function staffAccount(email: string): Promise<StaffAccount | undefined> {
  const [account] = await query<StaffAccount>(`${ACCOUNT_SELECT} WHERE a.email = $2`, [
    DEALS_WITH,
    email.trim().toLowerCase(),
  ]);
  return account && counting(account);
}

/** Ends every session `email` has here, as `by`, logging it when there were any. Returns how many. */
export async function endStaffSessions(email: string, by: string): Promise<number> {
  const [address] = normalise(email, []);
  return transaction(async (db) => {
    const ended = await query("DELETE FROM staff_sessions WHERE lower(email) = $1 RETURNING 1", [address], db);
    if (ended.length) await logChange(by, "end staff sessions", { email: address, sessions: ended.length }, db);
    return ended.length;
  });
}

/** The addresses to ask for an account or a permission: every admin here. */
export async function admins(db?: Queryable): Promise<string[]> {
  const rows = await query<{ email: string }>(
    `SELECT email FROM staff_permissions WHERE ${canOpenSql("permissions", `'${ADMIN_PART}'`)} ORDER BY email`,
    [],
    db,
  );
  return rows.map((row) => row.email);
}

/** Why a change to an account is refused: it would leave no admin, or a part with notifications with nobody on All for it. */
export type AccountRefusal = "last-admin" | "last";

/** How a change to an account ended: done, nothing to do, or refused. */
type AccountChange = "changed" | "unchanged" | AccountRefusal;

/** An address as kept, and its ticks as kept(). */
function normalise(email: string, permissions: readonly Permission[]): [string, Permission[]] {
  return [email.trim().toLowerCase(), kept(permissions)];
}

/** Whether taking Staff accounts from `email` would leave nobody here who can open it. */
async function wouldLeaveNoAdmin(email: string, db: Queryable): Promise<boolean> {
  const others = (await admins(db)).filter((admin) => admin !== email);
  return others.length === 0;
}

/**
 * Sets what `email`'s account can open here to exactly `permissions`, as `by`,
 * logging the change. Their choices of notifications are kept, and count
 * only while they can open their parts. Refuses to take Staff accounts from
 * the last who can open it, and to take a part from the last on All for
 * it; says "gone" for an account removed here since the page loaded.
 */
export async function setPermissions(
  email: string,
  permissions: readonly Permission[],
  by: string,
): Promise<AccountChange | "gone"> {
  const [address, to] = normalise(email, permissions);
  return transaction(async (db) => {
    await lockDealers(db);
    const [row] = await query<{ permissions: Permission[] }>(
      "SELECT permissions FROM staff_permissions WHERE email = $1 FOR UPDATE",
      [address],
      db,
    );
    if (!row) return "gone";
    const from = kept(row.permissions);
    if (from.join() === to.join()) return "unchanged";
    if (isAdmin(from) && !isAdmin(to) && (await wouldLeaveNoAdmin(address, db))) return "last-admin";
    if (await leavesNobody(address, { permissions: to }, db)) return "last";
    await query("UPDATE staff_permissions SET permissions = $2 WHERE email = $1", [address, to], db);
    await logChange(by, "set staff permissions", { email: address, from, to }, db);
    return "changed";
  });
}

/**
 * Takes `email` off this organisation, as `by`, logging it: what they could
 * open here goes, what they chose here and their sessions here, and logging
 * in here again gives them its newStaff. Once they're at no organisation,
 * the account goes too, with its Gmail (docs/concepts/staff-and-jobs.md,
 * "Staff"). Refuses for the last admin here, and the last on All for a part here; nothing to do for an
 * address with no account here.
 */
export async function removeStaffAccount(email: string, by: string): Promise<AccountChange> {
  const [address] = normalise(email, []);
  const change = await transaction(async (db): Promise<AccountChange> => {
    await lockDealers(db);
    const [row] = await query<{ permissions: Permission[] }>(
      "SELECT permissions FROM staff_permissions WHERE email = $1 FOR UPDATE",
      [address],
      db,
    );
    if (!row) return "unchanged";
    if (isAdmin(row.permissions) && (await wouldLeaveNoAdmin(address, db))) return "last-admin";
    if (await leavesNobody(address, null, db)) return "last";
    for (const table of ["staff_permissions", "deals_with", "staff_nav_seen"]) {
      await query(`DELETE FROM ${table} WHERE email = $1`, [address], db);
    }
    await query("DELETE FROM staff_sessions WHERE lower(email) = $1", [address], db);
    await logChange(by, "remove staff account", { email: address, permissions: row.permissions }, db);
    return "changed";
  });
  if (change === "changed" && !(await atAnyOrganisation(address))) {
    await query("DELETE FROM staff_accounts WHERE email = $1", [address]);
  }
  return change;
}

/** Whether `address` can open anything at any organisation: has a row of staff_permissions at one. */
async function atAnyOrganisation(address: string): Promise<boolean> {
  for (const organisation of ORGANISATIONS) {
    const rows = await inOrganisation(organisation, () =>
      query("SELECT 1 FROM staff_permissions WHERE email = $1", [address]),
    );
    if (rows.length) return true;
  }
  return false;
}
