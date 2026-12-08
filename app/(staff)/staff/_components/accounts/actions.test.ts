import { beforeEach, expect, it, vi } from "vitest";
import { createSession } from "@/lib/accounts/auth.server";
import { gmailAccounts } from "@/lib/email/gmail-accounts.server";
import { setDealsWith } from "@/lib/accounts/deals-with.server";
import { refused } from "@/lib/form-result";
import { query } from "@/lib/server/db.server";
import { connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectForbidden, expectRedirect, requestCookies } from "@/tests/next-headers";
import {
  addStaffAccountNow,
  disconnectMyGmail,
  endStaffSessionsNow,
  removeStaffAccountNow,
  setPermissionsNow,
  setNotificationsNow,
  setMyNotifications,
} from "./actions";

vi.mock("next/headers", () => import("@/tests/next-headers"));
// revalidatePath needs a Next request; here it only needs to have been asked.
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

/** Gives `email` an account that opens `permissions`, or sets an existing one's. */
const ticks = (email: string, permissions: string[]) =>
  query(
    `INSERT INTO staff_accounts (email, permissions, added_by) VALUES ($1, $2, 'a')
     ON CONFLICT (email) DO UPDATE SET permissions = $2`,
    [email, permissions],
  );

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describeWithDatabase("staff accounts' Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
    // The session made jo an account, with a new account's ticks; more come per test.
  });

  it("change nothing without a session", async () => {
    requestCookies.clear();
    const attempts = [
      () => removeStaffAccountNow(form({ email: "x@pauseai.uk" })),
      () => addStaffAccountNow(form({ email: "sam@pauseai.uk" })),
      () => setPermissionsNow(form({ email: "jo@pauseai.uk", "permission:admin": "on" })),
      () => endStaffSessionsNow(form({ email: "jo@pauseai.uk" })),
      () => setNotificationsNow(form({ email: "jo@pauseai.uk", "part:outreach/press": "on" })),
      () => setMyNotifications(form({ "part:outreach/press": "on" })),
    ];
    for (const attempt of attempts) expect(await expectRedirect(attempt)).toBe("/staff/login");
    expect(await query("SELECT email, permissions FROM staff_accounts")).toEqual([
      { email: "jo@pauseai.uk", permissions: ["outreach/press", "politicians/asks"] },
    ]);
    expect(await query("SELECT count(*)::int AS n FROM deals_with")).toEqual([{ n: 0 }]);
  });

  it("change nothing for someone who can't open Staff accounts", async () => {
    await expectForbidden(() => addStaffAccountNow(form({ email: "sam@pauseai.uk" })));
    await expectForbidden(() => setPermissionsNow(form({ email: "jo@pauseai.uk", "permission:admin": "on" })));
    await expectForbidden(() => removeStaffAccountNow(form({ email: "jo@pauseai.uk" })));
    await expectForbidden(() => setNotificationsNow(form({ email: "jo@pauseai.uk" })));
    expect(await query("SELECT email, permissions FROM staff_accounts")).toEqual([
      { email: "jo@pauseai.uk", permissions: ["outreach/press", "politicians/asks"] },
    ]);
  });

  it("addStaffAccountNow adds an account, setPermissionsNow sets what it opens, and removeStaffAccountNow removes one, as an admin", async () => {
    await ticks("jo@pauseai.uk", ["admin"]);
    expect(await expectRedirect(() => addStaffAccountNow(form({ email: "Samuel.Whitlock@pauseai.uk" })))).toBe(
      "/staff/admin/accounts/samuel.whitlock%40pauseai.uk",
    );
    expect(
      await expectRedirect(() =>
        setPermissionsNow(form({ email: "samuel.whitlock@pauseai.uk", "permission:supporters": "on" })),
      ),
    ).toBe("/staff/admin/accounts/samuel.whitlock%40pauseai.uk");
    expect(await query("SELECT email, permissions, added_by FROM staff_accounts ORDER BY email")).toEqual([
      { email: "jo@pauseai.uk", permissions: ["admin"], added_by: "login" },
      { email: "samuel.whitlock@pauseai.uk", permissions: ["supporters"], added_by: "jo@pauseai.uk" },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    // The last admin can't lose Staff accounts, and their page says so.
    expect(await expectRedirect(() => setPermissionsNow(form({ email: "jo@pauseai.uk" })))).toBe(
      "/staff/admin/accounts/jo%40pauseai.uk?notice=last-admin",
    );
    // Removed, the list says what that leaves them; one that isn't there, the same; the last admin, their page why not.
    expect(await expectRedirect(() => removeStaffAccountNow(form({ email: "samuel.whitlock@pauseai.uk" })))).toBe(
      "/staff/admin/accounts?notice=removed",
    );
    expect(await expectRedirect(() => removeStaffAccountNow(form({ email: "samuel.whitlock@pauseai.uk" })))).toBe(
      "/staff/admin/accounts?notice=removed",
    );
    // Setting what a removed account opens goes to the list, which says it's been removed.
    expect(
      await expectRedirect(() =>
        setPermissionsNow(form({ email: "samuel.whitlock@pauseai.uk", "permission:supporters": "on" })),
      ),
    ).toBe("/staff/admin/accounts?notice=removed");
    expect(await expectRedirect(() => removeStaffAccountNow(form({ email: "jo@pauseai.uk" })))).toBe(
      "/staff/admin/accounts/jo%40pauseai.uk?notice=last-admin",
    );
    expect(await query("SELECT count(*)::int AS n FROM staff_accounts")).toEqual([{ n: 1 }]);
    // An address not at pauseai.uk is refused, and the list says so; so is one that's no address at all, or nothing.
    for (const typed of [form({ email: "sam@example.com" }), form({ email: "nobody" }), new FormData()]) {
      expect(await expectRedirect(() => addStaffAccountNow(typed))).toBe("/staff/admin/accounts?notice=not-pauseai");
    }
    // A page's own address is the form's to fill in: without one, it's a bug in the form.
    await expect(removeStaffAccountNow(form({ email: "nobody" }))).rejects.toThrow(`"email" isn't an address`);
    await expect(setPermissionsNow(form({ email: "nobody" }))).rejects.toThrow(`"email" isn't an address`);
    expect(await query("SELECT count(*)::int AS n FROM staff_accounts")).toEqual([{ n: 1 }]);
  });

  it("setPermissionsNow and removeStaffAccountNow say on the page when they'd leave a part with nobody on All", async () => {
    await ticks("jo@pauseai.uk", ["admin"]);
    await ticks("sam@pauseai.uk", ["supporters"]);
    await setDealsWith("sam@pauseai.uk", ["supporters/waiting-room"], "a");
    expect(await expectRedirect(() => setPermissionsNow(form({ email: "sam@pauseai.uk" })))).toBe(
      "/staff/admin/accounts/sam%40pauseai.uk?notice=last",
    );
    expect(await expectRedirect(() => removeStaffAccountNow(form({ email: "sam@pauseai.uk" })))).toBe(
      "/staff/admin/accounts/sam%40pauseai.uk?notice=last",
    );
    expect(await query("SELECT email FROM deals_with")).toEqual([{ email: "sam@pauseai.uk" }]);
  });

  it("endStaffSessionsNow ends an account's sessions, as an admin, going back to the page", async () => {
    await createSession("samuel.whitlock@pauseai.uk");
    const end = () => endStaffSessionsNow(form({ email: "samuel.whitlock@pauseai.uk" }));
    await expectForbidden(end);
    expect(
      await query("SELECT count(*)::int AS n FROM staff_sessions WHERE email = 'samuel.whitlock@pauseai.uk'"),
    ).toEqual([{ n: 1 }]);
    await ticks("jo@pauseai.uk", ["admin/accounts"]);
    expect(await expectRedirect(end)).toBe("/staff/admin/accounts/samuel.whitlock%40pauseai.uk");
    expect(
      await query("SELECT count(*)::int AS n FROM staff_sessions WHERE email = 'samuel.whitlock@pauseai.uk'"),
    ).toEqual([{ n: 0 }]);
    // A row's own address is the form's to fill in: without one, it's a bug in the form.
    await expect(endStaffSessionsNow(new FormData())).rejects.toThrow(`"email" isn't an address`);
    expect(await query("SELECT actor, action FROM audit_log WHERE action = 'end staff sessions'")).toEqual([
      { actor: "jo@pauseai.uk", action: "end staff sessions" },
    ]);
  });

  it("disconnects your own Gmail", async () => {
    await connectTestGmail("jo@pauseai.uk");
    expect(await expectRedirect(disconnectMyGmail)).toBe("/staff/me?gmail=disconnected");
    expect(await gmailAccounts()).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("setNotificationsNow sets what a staff member is on All for and is emailed about, as an admin, refusing for one gone or the last on All", async () => {
    await ticks("sam@pauseai.uk", ["supporters", "politicians", "outreach", "admin/scheduled-jobs"]);
    const set = (fields: Record<string, string>) => setNotificationsNow(form(fields));
    await ticks("jo@pauseai.uk", ["admin"]);
    expect(
      await set({
        email: "Sam@PauseAI.uk",
        "part:outreach/press": "on",
        "part:politicians/mailings": "on",
        "email:outreach/press": "on",
      }),
    ).toEqual({ ok: true });
    // Of the parts Sam can open, all but Press; Errors, which they can't, isn't touched.
    const notEmailed = () => query("SELECT email, part FROM not_emailed ORDER BY part");
    expect(await notEmailed()).toEqual(
      [
        "admin/scheduled-jobs",
        "outreach/conferences",
        "outreach/events",
        "politicians/addresses-to-fix",
        "politicians/correspondence",
        "politicians/mailings",
        "supporters/broadcasts",
        "supporters/campaigns",
        "supporters/waiting-room",
      ].map((part) => ({ email: "sam@pauseai.uk", part })),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await query("SELECT actor FROM audit_log WHERE action = 'set deals with'")).toEqual([
      { actor: "jo@pauseai.uk" },
    ]);
    // Refused, it changes what's emailed no more than what's on All.
    expect(await set({ email: "sam@pauseai.uk", "part:politicians/mailings": "on" })).toEqual(refused("last"));
    expect(await notEmailed()).toHaveLength(9);
    expect(await set({ email: "lee@pauseai.uk", "part:politicians/mailings": "on" })).toEqual(refused("gone"));
    expect(await query("SELECT part FROM deals_with ORDER BY part")).toEqual([
      { part: "outreach/press" },
      { part: "politicians/mailings" },
    ]);
    // A page's own address is the form's to fill in: without one, it's a bug in the form.
    await expect(set({ "part:outreach/press": "on" })).rejects.toThrow(`"email" isn't an address`);
  });

  it("setMyNotifications sets what you're on All for, and which of yours aren't emailed, unless it'd leave one with nobody", async () => {
    await ticks("jo@pauseai.uk", ["supporters", "politicians", "outreach", "admin/scheduled-jobs"]);
    expect(
      await setMyNotifications(
        form({
          "part:politicians/mailings": "on",
          "part:outreach/events": "on",
          "email:politicians/mailings": "on",
          "email:supporters/broadcasts": "on",
        }),
      ),
    ).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await query("SELECT part FROM deals_with WHERE email = 'jo@pauseai.uk' ORDER BY part")).toEqual([
      { part: "outreach/events" },
      { part: "politicians/mailings" },
    ]);
    // Of the parts Jo can open, all but those ticked; Errors, which they can't, isn't touched.
    expect(await query("SELECT part FROM not_emailed ORDER BY part")).toEqual(
      [
        "admin/scheduled-jobs",
        "outreach/conferences",
        "outreach/events",
        "outreach/press",
        "politicians/addresses-to-fix",
        "politicians/correspondence",
        "supporters/campaigns",
        "supporters/waiting-room",
      ].map((part) => ({ part })),
    );
    // Leaving Events with nobody is refused, and changes what's emailed no more than what's on All.
    revalidatePath.mockClear();
    expect(await setMyNotifications(form({ "part:politicians/mailings": "on" }))).toEqual(refused("last"));
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(await query("SELECT count(*)::int AS n FROM not_emailed")).toEqual([{ n: 8 }]);
    expect(await query("SELECT count(*)::int AS n FROM deals_with")).toEqual([{ n: 2 }]);
  });
});
