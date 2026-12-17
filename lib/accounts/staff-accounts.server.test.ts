import type { AccountSort } from "./list-search";
import type { SortDirection } from "@/lib/staff-sort";
import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { createSession, sessionEmail } from "./auth.server";
import {
  addRows,
  connectTestGmail,
  describeWithDatabase,
  MAKES_DATABASES,
  useDatabaseUpTo,
  useTestDatabase,
} from "@/tests/database";
import { migrate } from "@/scripts/db-migrate.mjs";
import { inOrganisation } from "@/lib/server/organisation.server";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import {
  accountOf,
  accountOnLogin,
  addStaffAccount,
  admins,
  endStaffSessions,
  listStaffAccounts,
  removeStaffAccount,
  setPermissions,
  staffAccount,
} from "./staff-accounts.server";
import type { Permission } from "./permissions";
import { setDealsWith } from "./deals-with.server";

/** Gives `email` an account that opens `permissions`, as `by`. */
async function account(email: string, permissions: Permission[], by = "x") {
  await addStaffAccount(email, by);
  await setPermissions(email, permissions, by);
}

const log = () =>
  query<{ actor: string; action: string; details: unknown }>(
    "SELECT actor, action, details FROM audit_log ORDER BY id",
  );

/** Does `work` as Safe AI Alliance US. */
const atAlliance = <T>(work: () => Promise<T>) => inOrganisation(ALLIANCE_ORGANISATION, work);

describeWithDatabase("staff accounts", () => {
  useTestDatabase();

  it("lists each account's name, once they've logged in with one", async () => {
    await createSession("jo@pauseai.uk", false, null, "Jo Bloggs");
    await createSession("sam@pauseai.uk");
    expect((await listStaffAccounts()).map(({ email, name }) => [email, name])).toEqual([
      ["jo@pauseai.uk", "Jo Bloggs"],
      ["sam@pauseai.uk", null],
    ]);
  });

  it("sorts by a column, those with nothing in it last either way, then by address", async () => {
    await addRows(
      "staff_accounts",
      { email: "a@pauseai.uk", added_by: "x", added_at: "2026-01-02T00:00:00Z" },
      { email: "b@pauseai.uk", added_by: "x", added_at: "2026-01-03T00:00:00Z" },
      { email: "c@pauseai.uk", added_by: "x", added_at: "2026-01-01T00:00:00Z" },
    );
    await addRows(
      "staff_permissions",
      { email: "a@pauseai.uk", permissions: [], last_seen_at: null },
      { email: "b@pauseai.uk", permissions: [], last_seen_at: "2026-02-01T00:00:00Z" },
      { email: "c@pauseai.uk", permissions: [], last_seen_at: "2026-03-01T00:00:00Z" },
    );
    const emails = async (key: AccountSort, dir: SortDirection) =>
      (await listStaffAccounts({ key, dir })).map((account) => account.email[0]);
    expect((await listStaffAccounts()).map((account) => account.email[0])).toEqual(["a", "b", "c"]);
    expect(await emails("lastSeen", "desc")).toEqual(["c", "b", "a"]);
    expect(await emails("lastSeen", "asc")).toEqual(["b", "c", "a"]);
    expect(await emails("email", "desc")).toEqual(["c", "b", "a"]);
  });

  it("has nobody before anyone is added (the migration's admin is emptied with the rest in tests)", async () => {
    expect(await accountOf("jo@pauseai.uk")).toBeUndefined();
    expect(await listStaffAccounts()).toEqual([]);
    expect(await admins()).toEqual([]);
  });

  it("adds an account with a new account's ticks, sets them, lowercases the address, and logs each change once", async () => {
    expect(await addStaffAccount(" Jo@PauseAI.uk ", "admin@pauseai.uk")).toBe("changed");
    expect(await accountOf("JO@pauseai.uk")).toEqual({ permissions: ["outreach/press", "politicians/asks"] });
    expect(await addStaffAccount("jo@pauseai.uk", "admin@pauseai.uk")).toBe("unchanged");
    expect(await setPermissions("jo@pauseai.uk", ["politicians/asks", "outreach/press"], "admin@pauseai.uk")).toBe(
      "unchanged",
    );
    // A part under a ticked section is kept as the section alone, each once, in order.
    expect(
      await setPermissions(
        "jo@pauseai.uk",
        ["supporters/people", "admin", "supporters", "admin", "outreach/press"],
        "admin@pauseai.uk",
      ),
    ).toBe("changed");
    expect(await setPermissions("sam@pauseai.uk", ["admin"], "admin@pauseai.uk")).toBe("gone");
    await accountOnLogin("Samuel.Whitlock@pauseai.uk");
    const list = await listStaffAccounts();
    expect(list.map((a) => [a.email, a.permissions, a.addedBy])).toEqual([
      ["jo@pauseai.uk", ["admin", "outreach/press", "supporters"], "admin@pauseai.uk"],
      ["samuel.whitlock@pauseai.uk", ["outreach/press", "politicians/asks"], "login"],
    ]);
    expect(list[0].addedAt).toBeInstanceOf(Date);
    expect(await admins()).toEqual(["jo@pauseai.uk"]);
    expect(await log()).toEqual([
      {
        actor: "admin@pauseai.uk",
        action: "add staff account",
        details: { email: "jo@pauseai.uk", to: ["outreach/press", "politicians/asks"] },
      },
      {
        actor: "admin@pauseai.uk",
        action: "set staff permissions",
        details: {
          email: "jo@pauseai.uk",
          from: ["outreach/press", "politicians/asks"],
          to: ["admin", "outreach/press", "supporters"],
        },
      },
      {
        actor: "samuel.whitlock@pauseai.uk",
        action: "add staff account",
        details: { email: "samuel.whitlock@pauseai.uk", to: ["outreach/press", "politicians/asks"] },
      },
    ]);
  });

  it("counts as an admin whoever can open Staff accounts, by its section or the part alone", async () => {
    await account("jo@pauseai.uk", ["admin"]);
    await account("kim@pauseai.uk", ["admin/accounts"]);
    await account("sam@pauseai.uk", ["admin/errors", "supporters"]);
    expect(await admins()).toEqual(["jo@pauseai.uk", "kim@pauseai.uk"]);
  });

  it("lists when each last logged in and was seen, never until it has, and its sessions not yet expired", async () => {
    await addStaffAccount("samuel.whitlock@pauseai.uk", "admin@pauseai.uk");
    const jo = await createSession("jo@pauseai.uk");
    await createSession("Jo@pauseai.uk", true);
    await createSession("jo@pauseai.uk");
    await query(
      "UPDATE staff_sessions SET expires_at = now() - interval '1 minute' WHERE NOT remember AND token_hash <> encode(sha256($1::bytea), 'hex')",
      [jo],
    );
    await query(
      "UPDATE staff_permissions SET last_seen_at = now() - interval '1 hour', last_login_at = now() - interval '2 hours' WHERE email = 'jo@pauseai.uk'",
    );
    expect(await sessionEmail(jo)).toBe("jo@pauseai.uk");
    const [joRow, samRow] = await listStaffAccounts();
    expect(joRow).toMatchObject({ email: "jo@pauseai.uk", addedBy: "login", sessions: 2, gmailConnectedAt: null });
    // Seen just now, through the session; logged in two hours ago.
    expect(Date.now() - new Date(joRow.lastSeenAt!).getTime()).toBeLessThan(60_000);
    expect(new Date(joRow.lastLoginAt!).getTime()).toBeLessThan(new Date(joRow.lastSeenAt!).getTime());
    expect(samRow).toMatchObject({
      email: "samuel.whitlock@pauseai.uk",
      lastLoginAt: null,
      lastSeenAt: null,
      sessions: 0,
    });
  });

  it("ends every session of an account, logging it, and logs nothing when there were none", async () => {
    const jo = await createSession("jo@pauseai.uk");
    await createSession("jo@pauseai.uk");
    const sam = await createSession("samuel.whitlock@pauseai.uk");
    expect(await endStaffSessions("Jo@pauseai.uk", "admin@pauseai.uk")).toBe(2);
    expect(await endStaffSessions("jo@pauseai.uk", "admin@pauseai.uk")).toBe(0);
    expect(await sessionEmail(jo)).toBeUndefined();
    expect(await sessionEmail(sam)).toBe("samuel.whitlock@pauseai.uk");
    expect((await log()).filter((entry) => entry.action === "end staff sessions")).toEqual([
      { actor: "admin@pauseai.uk", action: "end staff sessions", details: { email: "jo@pauseai.uk", sessions: 2 } },
    ]);
  });

  it("refuses an address not at one of the organisation's staff domains", async () => {
    expect(await addStaffAccount("jo@example.com", "admin@pauseai.uk")).toBe("not-pauseai");
    expect(await addStaffAccount("jo@sub.pauseai.uk", "admin@pauseai.uk")).toBe("not-pauseai");
    expect(await listStaffAccounts()).toEqual([]);
  });

  it("removes an account with its sessions, and does nothing for one that isn't there", async () => {
    await account("jo@pauseai.uk", ["admin"]);
    await account("samuel.whitlock@pauseai.uk", ["supporters"]);
    const token = await createSession("Samuel.Whitlock@pauseai.uk");
    expect(await removeStaffAccount("Samuel.Whitlock@pauseai.uk", "jo@pauseai.uk")).toBe("changed");
    expect(await removeStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk")).toBe("unchanged");
    expect(await accountOf("samuel.whitlock@pauseai.uk")).toBeUndefined();
    expect(await sessionEmail(token)).toBeUndefined();
    expect((await log()).at(-1)).toEqual({
      actor: "jo@pauseai.uk",
      action: "remove staff account",
      details: { email: "samuel.whitlock@pauseai.uk", permissions: ["supporters"] },
    });
  });

  it("gives one account as the list has it, what it deals with too, by its address in any case", async () => {
    await account("jo@pauseai.uk", ["supporters", "outreach/press"]);
    await setDealsWith("jo@pauseai.uk", ["outreach/press", "supporters", "supporters/broadcasts"], "jo@pauseai.uk");
    const jo = await staffAccount(" Jo@PauseAI.uk ");
    expect(jo).toMatchObject({
      email: "jo@pauseai.uk",
      permissions: ["outreach/press", "supporters"],
      dealsWith: ["supporters", "supporters/broadcasts", "outreach/press"],
    });
    expect(jo).toEqual((await listStaffAccounts())[0]);
    // Only the choices that count: not the section's All once the section's whole tick has gone.
    await query("UPDATE staff_permissions SET permissions = '{supporters/broadcasts,outreach/press}'");
    expect(await staffAccount("jo@pauseai.uk")).toMatchObject({
      dealsWith: ["supporters/broadcasts", "outreach/press"],
    });
    expect(await staffAccount("sam@pauseai.uk")).toBeUndefined();
    await addStaffAccount("sam@pauseai.uk", "admin@pauseai.uk");
    expect(await staffAccount("sam@pauseai.uk")).toMatchObject({ dealsWith: [] });
  });

  it("never lets the last on All for a part go, by removal or by losing its tick, until there's another, and keeps its choices", async () => {
    await account("jo@pauseai.uk", ["supporters", "outreach/press"]);
    await setDealsWith("jo@pauseai.uk", ["supporters/waiting-room", "outreach/press"], "jo@pauseai.uk");
    expect(await removeStaffAccount("jo@pauseai.uk", "x")).toBe("last");
    expect(await setPermissions("jo@pauseai.uk", ["outreach/press"], "x")).toBe("last");
    expect(await accountOf("jo@pauseai.uk")).toEqual({ permissions: ["outreach/press", "supporters"] });
    await account("samuel.whitlock@pauseai.uk", ["supporters/waiting-room"]);
    await setDealsWith("samuel.whitlock@pauseai.uk", ["supporters/waiting-room"], "samuel.whitlock@pauseai.uk");
    // Losing Supporters stops the waiting room's choice counting, but keeps it, and leaves press.
    expect(await setPermissions("jo@pauseai.uk", ["outreach/press"], "x")).toBe("changed");
    expect(await staffAccount("jo@pauseai.uk")).toMatchObject({ dealsWith: ["outreach/press"] });
    expect(await removeStaffAccount("jo@pauseai.uk", "x")).toBe("last");
    await setPermissions("samuel.whitlock@pauseai.uk", ["supporters/waiting-room", "outreach/press"], "x");
    await setDealsWith("samuel.whitlock@pauseai.uk", ["supporters/waiting-room", "outreach/press"], "x");
    expect(await removeStaffAccount("jo@pauseai.uk", "x")).toBe("changed");
    expect(await query("SELECT email, part FROM deals_with ORDER BY part")).toEqual([
      { email: "samuel.whitlock@pauseai.uk", part: "outreach/press" },
      { email: "samuel.whitlock@pauseai.uk", part: "supporters/waiting-room" },
    ]);
  });

  it("never lets the last admin go, by removal or by losing Staff accounts, until there's another", async () => {
    await account("jo@pauseai.uk", ["admin"]);
    expect(await removeStaffAccount("jo@pauseai.uk", "jo@pauseai.uk")).toBe("last-admin");
    expect(await setPermissions("jo@pauseai.uk", ["admin/errors"], "jo@pauseai.uk")).toBe("last-admin");
    expect(await accountOf("jo@pauseai.uk")).toEqual({ permissions: ["admin"] });
    // Losing the section but keeping the part keeps them an admin.
    expect(await setPermissions("jo@pauseai.uk", ["admin/accounts"], "jo@pauseai.uk")).toBe("changed");
    await account("samuel.whitlock@pauseai.uk", ["admin/accounts"]);
    expect(await setPermissions("jo@pauseai.uk", ["supporters"], "jo@pauseai.uk")).toBe("changed");
    expect(await removeStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk")).toBe("last-admin");
    expect(await admins()).toEqual(["samuel.whitlock@pauseai.uk"]);
  });
});

describeWithDatabase("staff accounts at two organisations", () => {
  useTestDatabase();

  it("lists, ticks and counts admins for each organisation apart, while the account is one", async () => {
    await account("jo@pauseai.uk", ["admin"]);
    await account("samuel.whitlock@pauseai.uk", ["supporters"]);
    expect(await atAlliance(() => addStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk"))).toBe("changed");
    // Samuel is Safe AI Alliance US's only admin, and Jo isn't there at all.
    expect(await atAlliance(() => setPermissions("samuel.whitlock@pauseai.uk", ["admin"], "jo@pauseai.uk"))).toBe(
      "changed",
    );
    expect(await atAlliance(() => listStaffAccounts())).toMatchObject([
      { email: "samuel.whitlock@pauseai.uk", permissions: ["admin"], addedBy: "x" },
    ]);
    expect(await atAlliance(() => admins())).toEqual(["samuel.whitlock@pauseai.uk"]);
    expect(await atAlliance(() => accountOf("jo@pauseai.uk"))).toBeUndefined();
    expect(await atAlliance(() => staffAccount("jo@pauseai.uk"))).toBeUndefined();
    expect(await atAlliance(() => setPermissions("jo@pauseai.uk", ["admin"], "samuel.whitlock@pauseai.uk"))).toBe(
      "gone",
    );
    expect(await atAlliance(() => setPermissions("samuel.whitlock@pauseai.uk", [], "jo@pauseai.uk"))).toBe(
      "last-admin",
    );
    // At PauseAI UK nothing has changed.
    expect((await listStaffAccounts()).map((one) => [one.email, one.permissions])).toEqual([
      ["jo@pauseai.uk", ["admin"]],
      ["samuel.whitlock@pauseai.uk", ["supporters"]],
    ]);
    expect(await admins()).toEqual(["jo@pauseai.uk"]);
    // Each change is in its own organisation's log.
    expect((await atAlliance(log)).map(({ action }) => action)).toEqual(["add staff account", "set staff permissions"]);
  });

  it("keeps each organisation's sessions, logins and last seen apart, and ends them there alone", async () => {
    await account("jo@pauseai.uk", ["admin"]);
    await atAlliance(() => account("jo@pauseai.uk", ["admin"]));
    const atPauseAI = await createSession("jo@pauseai.uk");
    await createSession("jo@pauseai.uk");
    await query(
      "UPDATE staff_permissions SET last_login_at = '2026-01-01T00:00:00Z', last_seen_at = '2026-01-02T00:00:00Z'",
    );
    const allianceSession = await atAlliance(() => createSession("jo@pauseai.uk"));

    // A session is found only at its own organisation's address.
    expect(await sessionEmail(allianceSession)).toBeUndefined();
    expect(await atAlliance(() => sessionEmail(atPauseAI))).toBeUndefined();
    expect(await atAlliance(() => staffAccount("jo@pauseai.uk"))).toMatchObject({ sessions: 1 });
    // Logging in at Safe AI Alliance US left PauseAI UK's times alone; being seen there moves its last seen.
    expect(await staffAccount("jo@pauseai.uk")).toMatchObject({
      sessions: 2,
      lastLoginAt: new Date("2026-01-01T00:00:00Z"),
      lastSeenAt: new Date("2026-01-02T00:00:00Z"),
    });
    await sessionEmail(atPauseAI);
    expect(Date.now() - (await staffAccount("jo@pauseai.uk"))!.lastSeenAt!.getTime()).toBeLessThan(60_000);

    // Logging Jo out everywhere at Safe AI Alliance US leaves her logged in at PauseAI UK.
    expect(await atAlliance(() => endStaffSessions("jo@pauseai.uk", "jo@pauseai.uk"))).toBe(1);
    expect(await sessionEmail(atPauseAI)).toBe("jo@pauseai.uk");
    expect(await atAlliance(() => staffAccount("jo@pauseai.uk"))).toMatchObject({ sessions: 0 });
  });

  it("removes someone from this organisation alone, and the account once they're at none", async () => {
    await account("jo@pauseai.uk", ["admin", "supporters"]);
    await setDealsWith("jo@pauseai.uk", ["supporters/broadcasts"], "jo@pauseai.uk");
    await atAlliance(() => account("jo@pauseai.uk", ["admin"]));
    await account("samuel.whitlock@pauseai.uk", ["supporters"]);
    await atAlliance(() => addStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk"));
    const token = await createSession("samuel.whitlock@pauseai.uk");
    const allianceToken = await atAlliance(() => createSession("samuel.whitlock@pauseai.uk"));
    await setDealsWith("samuel.whitlock@pauseai.uk", ["supporters/broadcasts"], "jo@pauseai.uk");

    // Off Safe AI Alliance US, and logged out there: still at PauseAI UK, with what they chose there, and still logged in.
    expect(await atAlliance(() => removeStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk"))).toBe("changed");
    expect((await atAlliance(() => listStaffAccounts())).map((one) => one.email)).toEqual(["jo@pauseai.uk"]);
    expect(await atAlliance(() => query("SELECT email FROM staff_sessions"))).toEqual([]);
    expect(await atAlliance(() => sessionEmail(allianceToken))).toBeUndefined();
    expect(await accountOf("samuel.whitlock@pauseai.uk")).toEqual({ permissions: ["supporters"] });
    expect(await query("SELECT part FROM deals_with WHERE email = 'samuel.whitlock@pauseai.uk'")).toEqual([
      { part: "supporters/broadcasts" },
    ]);
    expect(await sessionEmail(token)).toBe("samuel.whitlock@pauseai.uk");

    // Off PauseAI UK too: at no organisation, so the account goes, and its sessions.
    expect(await removeStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk")).toBe("changed");
    expect(await query("SELECT email FROM staff_accounts WHERE email = 'samuel.whitlock@pauseai.uk'")).toEqual([]);
    expect(await query("SELECT email FROM deals_with")).toEqual([{ email: "jo@pauseai.uk" }]);
    expect(await sessionEmail(token)).toBeUndefined();
  });

  it("disconnects the Gmail of someone removed from the organisation it's connected at, though they're at another", async () => {
    await account("jo@pauseai.uk", ["admin"]);
    await account("samuel.whitlock@pauseai.uk", ["supporters"]);
    await atAlliance(() => addStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk"));
    await connectTestGmail("samuel.whitlock@pauseai.uk");
    expect(await removeStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk")).toBe("changed");
    expect(await query("SELECT email FROM staff_accounts WHERE email = 'samuel.whitlock@pauseai.uk'")).toHaveLength(1);
    expect(await query("SELECT email FROM gmail_connections")).toEqual([]);
  });
});

describeWithDatabase("migration 0216_gmail_connections", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0215");

  it("gives every connected Gmail to PauseAI UK, and lets an account be at any domain", async () => {
    await query(
      `INSERT INTO staff_accounts (email, added_by, gmail_token, gmail_connected_at, gmail_history_id, gmail_name)
       VALUES ('jo@pauseai.uk', 'x', 'jo', '2026-01-01T00:00:00Z', '7', 'Jo Bloggs'),
         ('sam@pauseai.uk', 'x', NULL, NULL, NULL, NULL), ('kim@pauseai.uk', 'x', 'kim', now(), '9', NULL)`,
    );
    await query(
      "INSERT INTO staff_permissions (email, permissions) VALUES ('jo@pauseai.uk', '{}'), ('sam@pauseai.uk', '{}')",
    );
    await atAlliance(() => query("INSERT INTO staff_permissions (email, permissions) VALUES ('kim@pauseai.uk', '{}')"));
    // Sam's Gmail disconnected at PauseAI UK, and at Safe AI Alliance US, where Sam isn't, so nothing would end it.
    const disconnected =
      "INSERT INTO notifications (kind, gmail_account) VALUES ('gmail-disconnected', 'sam@pauseai.uk')";
    await query(disconnected);
    await atAlliance(() => query(disconnected));
    expect(migrate(db.url, { appliedUpTo: "0215" })).toContain("0216_gmail_connections");
    // Kim, at Safe AI Alliance US alone, isn't PauseAI UK's to read, so theirs goes.
    expect(
      await query("SELECT email, token::text, connected_at, history_id, name, org_id FROM gmail_connections"),
    ).toEqual([
      {
        email: "jo@pauseai.uk",
        token: "\\x6a6f",
        connected_at: new Date("2026-01-01T00:00:00Z"),
        history_id: "7",
        name: "Jo Bloggs",
        org_id: 1,
      },
    ]);
    expect(await atAlliance(() => query("SELECT email FROM gmail_connections"))).toEqual([]);
    expect(await query("SELECT gmail_account FROM notifications")).toEqual([{ gmail_account: "sam@pauseai.uk" }]);
    expect(await atAlliance(() => query("SELECT gmail_account FROM notifications"))).toEqual([]);
    await query("INSERT INTO staff_accounts (email, added_by) VALUES ('hello@safeaialliance.us', 'x')");
  });
});

describeWithDatabase("migration 0199_staff_permissions", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0198");

  it("gives what each account could open to PauseAI UK, and leaves Safe AI Alliance US with nobody", async () => {
    await query(
      `INSERT INTO staff_accounts (email, permissions, added_by) VALUES ('jo@pauseai.uk', '{supporters}', 'x'),
        ('samuel.whitlock@pauseai.uk', '{}', 'x')`,
    );
    expect(migrate(db.url, { appliedUpTo: "0198" })).toContain("0199_staff_permissions");
    expect((await listStaffAccounts()).map((one) => [one.email, one.permissions])).toEqual([
      ["admin@pauseai.uk", ["admin", "outreach", "politicians", "supporters"]],
      ["jo@pauseai.uk", ["supporters"]],
      ["samuel.whitlock@pauseai.uk", []],
    ]);
    // 0201 gives Safe AI Alliance US its first staff (below).
    expect((await atAlliance(() => listStaffAccounts())).map((one) => one.email)).toEqual([
      "admin@pauseai.uk",
      "jo@pauseai.uk",
    ]);
    expect(
      await query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'staff_accounts' AND column_name = 'permissions'",
      ),
    ).toEqual([]);
  });
});

describeWithDatabase("migration 0201_organisation_keys", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0200");

  it("gives Safe AI Alliance US whoever opens PauseAI UK's supporters, and its admins, on All for its jobs; and its march's sign-ups to Luma", async () => {
    await atAlliance(() =>
      query(
        `INSERT INTO form_entries (form, name, email, contact_consent) VALUES ('march-2027-02', 'Jane Smith', 'jane@example.com', false)`,
      ),
    );
    await query(
      `INSERT INTO staff_accounts (email, added_by) VALUES ('jo@pauseai.uk', 'x'), ('sam@pauseai.uk', 'x'),
        ('ali@pauseai.uk', 'x'), ('kim@pauseai.uk', 'x')`,
    );
    await query(
      `INSERT INTO staff_permissions (email, permissions, org_id) VALUES ('jo@pauseai.uk', '{supporters}', 1),
        ('sam@pauseai.uk', '{supporters/people,outreach}', 1), ('ali@pauseai.uk', '{admin/accounts}', 1),
        ('kim@pauseai.uk', '{outreach}', 1)`,
    );
    expect(migrate(db.url, { appliedUpTo: "0200" })).toContain("0201_organisation_keys");
    expect((await atAlliance(() => listStaffAccounts())).map((one) => [one.email, one.permissions])).toEqual([
      ["admin@pauseai.uk", ["admin", "supporters/people"]],
      ["ali@pauseai.uk", ["admin"]],
      ["jo@pauseai.uk", ["supporters/people"]],
      ["sam@pauseai.uk", ["supporters/people"]],
    ]);
    expect(await atAlliance(() => query("SELECT email, part FROM deals_with ORDER BY email"))).toEqual([
      { email: "admin@pauseai.uk", part: "admin/scheduled-jobs" },
      { email: "ali@pauseai.uk", part: "admin/scheduled-jobs" },
    ]);
    // Not yet sent to the march's event, so the Luma import sends it once Safe AI Alliance US has a key.
    expect(await atAlliance(() => query("SELECT event_id, status FROM form_entry_luma"))).toEqual([
      { event_id: "evt-bIbpR6iCtyjwORE", status: "not-configured" },
    ]);
  });
});

describeWithDatabase("migration 0202_staff_sessions_within_organisations", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0201");

  it("gives every session, and when each last logged in and was seen, to PauseAI UK", async () => {
    await query(
      `INSERT INTO staff_accounts (email, added_by, last_login_at, last_seen_at)
       VALUES ('jo@pauseai.uk', 'x', '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z')`,
    );
    await query("INSERT INTO staff_permissions (email, permissions) VALUES ('jo@pauseai.uk', '{supporters}')");
    await atAlliance(() =>
      query("INSERT INTO staff_permissions (email, permissions) VALUES ('jo@pauseai.uk', '{supporters/people}')"),
    );
    await query(
      `INSERT INTO staff_sessions (token_hash, email, expires_at) VALUES ('kept', 'jo@pauseai.uk', now() + interval '1 day')`,
    );
    expect(migrate(db.url, { appliedUpTo: "0201" })).toContain("0202_staff_sessions_within_organisations");
    expect(await staffAccount("jo@pauseai.uk")).toMatchObject({
      sessions: 1,
      lastLoginAt: new Date("2026-01-01T00:00:00Z"),
      lastSeenAt: new Date("2026-01-02T00:00:00Z"),
    });
    expect(await atAlliance(() => staffAccount("jo@pauseai.uk"))).toMatchObject({
      sessions: 0,
      lastLoginAt: null,
      lastSeenAt: null,
    });
  });
});
