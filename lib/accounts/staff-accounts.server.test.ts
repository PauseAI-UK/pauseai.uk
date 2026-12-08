import type { AccountSort } from "./list-search";
import type { SortDirection } from "@/lib/staff-sort";
import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { createSession, sessionEmail } from "./auth.server";
import { addRows, describeWithDatabase, useTestDatabase } from "@/tests/database";
import {
  accountOf,
  admins,
  endStaffSessions,
  listStaffAccounts,
  removeStaffAccount,
  saveStaffAccount,
  staffAccount,
} from "./staff-accounts.server";
import { setDealsWith } from "./deals-with.server";

const log = () =>
  query<{ actor: string; action: string; details: unknown }>(
    "SELECT actor, action, details FROM audit_log ORDER BY id",
  );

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
      { email: "a@pauseai.uk", permissions: [], added_by: "x", added_at: "2026-01-02T00:00:00Z", last_seen_at: null },
      {
        email: "b@pauseai.uk",
        permissions: [],
        added_by: "x",
        added_at: "2026-01-03T00:00:00Z",
        last_seen_at: "2026-02-01T00:00:00Z",
      },
      {
        email: "c@pauseai.uk",
        permissions: [],
        added_by: "x",
        added_at: "2026-01-01T00:00:00Z",
        last_seen_at: "2026-03-01T00:00:00Z",
      },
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

  it("adds an account, with or without permissions, changes them, lowercases the address, and logs each change once", async () => {
    expect(await saveStaffAccount(" Jo@PauseAI.uk ", [], "admin@pauseai.uk")).toBe("changed");
    expect(await accountOf("JO@pauseai.uk")).toEqual({ permissions: [] });
    expect(await saveStaffAccount("jo@pauseai.uk", [], "admin@pauseai.uk")).toBe("unchanged");
    expect(await saveStaffAccount("jo@pauseai.uk", ["supporters", "supporters", "admin"], "admin@pauseai.uk")).toBe(
      "changed",
    );
    expect(await saveStaffAccount("samuel.whitlock@pauseai.uk", ["supporters"], "jo@pauseai.uk")).toBe("changed");
    // Admin alone is saved with supporters, which it brings; and so is one kept with admin alone.
    expect(await saveStaffAccount("kim@pauseai.uk", ["admin"], "jo@pauseai.uk")).toBe("changed");
    expect(await accountOf("kim@pauseai.uk")).toEqual({ permissions: ["admin", "supporters"] });
    await query("UPDATE staff_accounts SET permissions = '{admin}' WHERE email = 'kim@pauseai.uk'");
    expect(await accountOf("kim@pauseai.uk")).toEqual({ permissions: ["admin", "supporters"] });
    expect(await saveStaffAccount("kim@pauseai.uk", ["admin", "supporters"], "jo@pauseai.uk")).toBe("unchanged");
    await query("DELETE FROM staff_accounts WHERE email = 'kim@pauseai.uk'");
    await query("DELETE FROM audit_log WHERE details->>'email' = 'kim@pauseai.uk'");
    const list = await listStaffAccounts();
    expect(list.map((a) => [a.email, a.permissions, a.addedBy])).toEqual([
      ["jo@pauseai.uk", ["admin", "supporters"], "admin@pauseai.uk"],
      ["samuel.whitlock@pauseai.uk", ["supporters"], "jo@pauseai.uk"],
    ]);
    expect(list[0].addedAt).toBeInstanceOf(Date);
    expect(await admins()).toEqual(["jo@pauseai.uk"]);
    expect(await log()).toEqual([
      { actor: "admin@pauseai.uk", action: "add staff account", details: { email: "jo@pauseai.uk", to: [] } },
      {
        actor: "admin@pauseai.uk",
        action: "set staff permissions",
        details: { email: "jo@pauseai.uk", from: [], to: ["admin", "supporters"] },
      },
      {
        actor: "jo@pauseai.uk",
        action: "add staff account",
        details: { email: "samuel.whitlock@pauseai.uk", to: ["supporters"] },
      },
    ]);
  });

  it("lists when each last logged in and was seen, never until it has, and its sessions not yet expired", async () => {
    await saveStaffAccount("samuel.whitlock@pauseai.uk", [], "admin@pauseai.uk");
    const jo = await createSession("jo@pauseai.uk");
    await createSession("Jo@pauseai.uk", true);
    await createSession("jo@pauseai.uk");
    await query(
      "UPDATE staff_sessions SET expires_at = now() - interval '1 minute' WHERE NOT remember AND token_hash <> encode(sha256($1::bytea), 'hex')",
      [jo],
    );
    await query(
      "UPDATE staff_accounts SET last_seen_at = now() - interval '1 hour', last_login_at = now() - interval '2 hours' WHERE email = 'jo@pauseai.uk'",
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

  it("refuses an address not at pauseai.uk, and so does the table", async () => {
    expect(await saveStaffAccount("jo@example.com", [], "admin@pauseai.uk")).toBe("not-pauseai");
    expect(await saveStaffAccount("jo@sub.pauseai.uk", [], "admin@pauseai.uk")).toBe("not-pauseai");
    await expect(query("INSERT INTO staff_accounts (email, added_by) VALUES ('jo@example.com', 'x')")).rejects.toThrow(
      /staff_accounts_email_pauseai/,
    );
    expect(await listStaffAccounts()).toEqual([]);
  });

  it("removes an account with its sessions, and does nothing for one that isn't there", async () => {
    await saveStaffAccount("jo@pauseai.uk", ["admin"], "x");
    await saveStaffAccount("samuel.whitlock@pauseai.uk", ["supporters"], "x");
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
    await saveStaffAccount("jo@pauseai.uk", ["supporters"], "admin@pauseai.uk");
    await setDealsWith("jo@pauseai.uk", ["outreach/press", "supporters/broadcasts"], "jo@pauseai.uk");
    const jo = await staffAccount(" Jo@PauseAI.uk ");
    expect(jo).toMatchObject({
      email: "jo@pauseai.uk",
      permissions: ["supporters"],
      dealsWith: ["supporters/broadcasts", "outreach/press"],
    });
    expect(jo).toEqual((await listStaffAccounts())[0]);
    expect(await staffAccount("sam@pauseai.uk")).toBeUndefined();
    await saveStaffAccount("sam@pauseai.uk", [], "admin@pauseai.uk");
    expect(await staffAccount("sam@pauseai.uk")).toMatchObject({ dealsWith: [] });
  });

  it("never lets the last on All for a part go, by removal or by losing what it needs, until there's another", async () => {
    await saveStaffAccount("jo@pauseai.uk", ["supporters"], "x");
    await setDealsWith("jo@pauseai.uk", ["supporters/waiting-room", "outreach/press"], "jo@pauseai.uk");
    expect(await removeStaffAccount("jo@pauseai.uk", "x")).toBe("last");
    expect(await saveStaffAccount("jo@pauseai.uk", [], "x")).toBe("last");
    expect(await accountOf("jo@pauseai.uk")).toEqual({ permissions: ["supporters"] });
    await saveStaffAccount("samuel.whitlock@pauseai.uk", ["supporters"], "x");
    await setDealsWith("samuel.whitlock@pauseai.uk", ["supporters/waiting-room"], "samuel.whitlock@pauseai.uk");
    // Losing supporters takes the waiting room, which it allowed, and leaves press, which needs nothing.
    expect(await saveStaffAccount("jo@pauseai.uk", [], "x")).toBe("changed");
    expect(await staffAccount("jo@pauseai.uk")).toMatchObject({ dealsWith: ["outreach/press"] });
    expect(await removeStaffAccount("jo@pauseai.uk", "x")).toBe("last");
    await setDealsWith("samuel.whitlock@pauseai.uk", ["supporters/waiting-room", "outreach/press"], "x");
    expect(await removeStaffAccount("jo@pauseai.uk", "x")).toBe("changed");
    expect(await query("SELECT email, part FROM deals_with ORDER BY part")).toEqual([
      { email: "samuel.whitlock@pauseai.uk", part: "outreach/press" },
      { email: "samuel.whitlock@pauseai.uk", part: "supporters/waiting-room" },
    ]);
  });

  it("never lets the last admin go, by removal or by losing admin, until there's another", async () => {
    await saveStaffAccount("jo@pauseai.uk", ["admin"], "x");
    expect(await removeStaffAccount("jo@pauseai.uk", "jo@pauseai.uk")).toBe("last-admin");
    expect(await saveStaffAccount("jo@pauseai.uk", ["supporters"], "jo@pauseai.uk")).toBe("last-admin");
    expect(await accountOf("jo@pauseai.uk")).toEqual({ permissions: ["admin", "supporters"] });
    await saveStaffAccount("samuel.whitlock@pauseai.uk", ["admin"], "jo@pauseai.uk");
    expect(await saveStaffAccount("jo@pauseai.uk", ["supporters"], "jo@pauseai.uk")).toBe("changed");
    expect(await removeStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk")).toBe("last-admin");
    expect(await admins()).toEqual(["samuel.whitlock@pauseai.uk"]);
  });
});
