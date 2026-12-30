import { staffHref } from "@/lib/staff-links";
import { beforeEach, expect, it, vi } from "vitest";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectForbidden, expectNotFound, expectRedirect, requestCookies, requestHeaders } from "@/tests/next-headers";
import { query } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION, type Organisation } from "@/lib/organisations";
import {
  createSession,
  deleteSession,
  endSession,
  listSessions,
  requireStaff,
  sessionEmail,
  sessionId,
  staffViewing,
} from "./auth.server";
import { addStaffAccount, setPermissions } from "./staff-accounts.server";
import { logTiming } from "@/lib/server/request-timing.server";

vi.mock("next/headers", () => import("@/tests/next-headers"));
vi.mock("@/lib/server/request-timing.server", async (original) => ({
  ...(await original<typeof import("@/lib/server/request-timing.server")>()),
  logTiming: vi.fn(),
}));

describeWithDatabase("staff sessions", () => {
  useTestDatabase();
  beforeEach(() => requestCookies.clear());

  it("keeps the name Google gives at each login, and the last one when a login gives none", async () => {
    const name = async () =>
      (await query<{ name: string | null }>("SELECT name FROM staff_accounts WHERE email = 'jo@pauseai.uk'"))[0].name;
    await createSession("jo@pauseai.uk");
    expect(await name()).toBeNull();
    await createSession("Jo@pauseai.uk", false, null, "Jo Bloggs");
    expect(await name()).toBe("Jo Bloggs");
    await createSession("jo@pauseai.uk", false, null, "");
    expect(await name()).toBe("Jo Bloggs");
    await createSession("jo@pauseai.uk", false, null, "Jo Smith");
    expect(await name()).toBe("Jo Smith");
  });

  it("stores only a hash of the token, finds the session by it, and lasts a day, or 30 days renewed on use when kept", async () => {
    const token = await createSession("jo@pauseai.uk");
    const hours = async (t: string) =>
      (
        await query<{ hours: number }>(
          "SELECT round(extract(epoch FROM expires_at - now()) / 3600)::int AS hours FROM staff_sessions WHERE token_hash = encode(sha256($1::bytea), 'hex')",
          [t],
        )
      )[0].hours;
    const [row] = await query<{ token_hash: string }>("SELECT token_hash FROM staff_sessions");
    expect(row.token_hash).not.toContain(token);
    expect(await hours(token)).toBe(24);
    expect(await sessionEmail(token)).toBe("jo@pauseai.uk");
    expect(await hours(token)).toBe(24);
    expect(await sessionEmail("guess")).toBeUndefined();

    const kept = await createSession("jo@pauseai.uk", true);
    expect(await hours(kept)).toBe(720);
    await query("UPDATE staff_sessions SET expires_at = now() + interval '1 day' WHERE remember");
    expect(await sessionEmail(kept)).toBe("jo@pauseai.uk");
    expect(await hours(kept)).toBe(720);
  });

  it("ends a session, and ignores and clears expired ones", async () => {
    const token = await createSession("jo@pauseai.uk");
    await deleteSession(token);
    expect(await sessionEmail(token)).toBeUndefined();

    const old = await createSession("old@pauseai.uk");
    await query("UPDATE staff_sessions SET expires_at = now() - interval '1 minute'");
    expect(await sessionEmail(old)).toBeUndefined();
    await createSession("new@pauseai.uk");
    expect(await query("SELECT email FROM staff_sessions")).toEqual([{ email: "new@pauseai.uk" }]);
  });

  it("gives an address a new account's ticks on its first login, logged, and keeps an existing one", async () => {
    await createSession("jo@pauseai.uk");
    await addStaffAccount("samuel.whitlock@pauseai.uk", "jo@pauseai.uk");
    await setPermissions("samuel.whitlock@pauseai.uk", ["admin"], "jo@pauseai.uk");
    await createSession("samuel.whitlock@pauseai.uk");
    await createSession("jo@pauseai.uk");
    expect(
      await query(
        "SELECT a.email, p.permissions, a.added_by FROM staff_accounts a JOIN staff_permissions p USING (email) ORDER BY email",
      ),
    ).toEqual([
      { email: "jo@pauseai.uk", permissions: ["outreach/press", "politicians/asks"], added_by: "login" },
      { email: "samuel.whitlock@pauseai.uk", permissions: ["admin"], added_by: "jo@pauseai.uk" },
    ]);
    expect(
      await query("SELECT actor, action, details FROM audit_log WHERE details->>'email' = 'jo@pauseai.uk'"),
    ).toEqual([
      {
        actor: "jo@pauseai.uk",
        action: "add staff account",
        details: { email: "jo@pauseai.uk", to: ["outreach/press", "politicians/asks"] },
      },
    ]);
  });

  it("gives an account its first login at another organisation that organisation's ticks, keeping what it opens at the first", async () => {
    await createSession("jo@pauseai.uk");
    await setPermissions("jo@pauseai.uk", ["supporters"], "admin@pauseai.uk");
    const token = await createSession("jo@pauseai.uk");
    requestCookies.set("staff_session", token);
    // A session is PauseAI UK's, so at March to Freeze AI it goes to the login page, which gives Jo a row there.
    const atAlliance = () => inOrganisation(ALLIANCE_ORGANISATION, () => requireStaff("dashboard"));
    expect(await expectRedirect(atAlliance)).toBe("/staff/login");
    requestCookies.set(
      "staff_session",
      await inOrganisation(ALLIANCE_ORGANISATION, () => createSession("jo@pauseai.uk")),
    );
    expect(await atAlliance()).toMatchObject({ email: "jo@pauseai.uk", permissions: ALLIANCE_ORGANISATION.newStaff });
    requestCookies.set("staff_session", token);
    expect(await requireStaff("supporters/people")).toMatchObject({ permissions: ["supporters"] });
    expect(
      await inOrganisation(ALLIANCE_ORGANISATION, () =>
        query("SELECT actor, action, details FROM audit_log WHERE action = 'add staff account'"),
      ),
    ).toEqual([{ actor: "jo@pauseai.uk", action: "add staff account", details: { email: "jo@pauseai.uk", to: [] } }]);
  });

  it("requireStaff opens only the parts an organisation has: a section's tick opens its parts of it, and a part it hasn't is no page", async () => {
    const some: Organisation = { ...ALLIANCE_ORGANISATION, parts: ["supporters/people", "admin/accounts"] };
    const token = await inOrganisation(some, () => createSession("jo@pauseai.uk"));
    requestCookies.set("staff_session", token);
    await inOrganisation(some, async () => {
      await setPermissions("jo@pauseai.uk", ["supporters", "outreach"], "admin@pauseai.uk");
      expect(await requireStaff("supporters/people")).toMatchObject({
        organisation: some,
        permissions: ["supporters/people"],
      });
      // A part it has that they can't open says so; one it hasn't is a 404, whatever they've ticked.
      await expectForbidden(() => requireStaff("admin/accounts"));
      await expectNotFound(() => requireStaff("supporters/broadcasts"));
      await expectNotFound(() => requireStaff("outreach/events"));
      expect(await requireStaff("dashboard")).toMatchObject({ permissions: ["supporters/people"] });
    });
  });

  it("requireStaff returns the staff member for a current session, in a place they can open", async () => {
    const token = await createSession("jo@pauseai.uk");
    requestCookies.set("staff_session", token);
    expect(await requireStaff("dashboard")).toEqual({
      email: "jo@pauseai.uk",
      token,
      organisation: PAUSEAI_UK_ORGANISATION,
      permissions: ["outreach/press", "politicians/asks"],
      sessions: 1,
    });
    expect(await requireStaff("me")).toMatchObject({ email: "jo@pauseai.uk" });
    expect(await requireStaff("outreach/press")).toMatchObject({ email: "jo@pauseai.uk" });
    await expectForbidden(() => requireStaff("outreach/events"));
    // A section's tick opens every part of it.
    await query("UPDATE staff_permissions SET permissions = '{supporters}' WHERE email = 'jo@pauseai.uk'");
    expect(await requireStaff("supporters/waiting-room")).toMatchObject({ permissions: ["supporters"] });
    await expectForbidden(() => requireStaff("admin/errors"));
    expect(await staffViewing()).toMatchObject({ email: "jo@pauseai.uk" });
    // A session whose account has gone goes to the login page.
    await query("DELETE FROM staff_accounts WHERE email = 'jo@pauseai.uk'");
    expect(await expectRedirect(() => requireStaff("dashboard"))).toBe("/staff/login");
  });

  it("requireStaff sends a button's press in a part they can't open to that part's page, which says so", async () => {
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
    await query("UPDATE staff_permissions SET permissions = '{outreach}' WHERE email = 'jo@pauseai.uk'");
    // Email those going, on an event's page, makes a broadcast: it's Broadcasts they need, not the page's Events.
    requestHeaders.set("x-staff-path", staffHref.event("evt-1"));
    requestHeaders.set("next-action", "abc123");
    try {
      expect(await expectRedirect(() => requireStaff("supporters/broadcasts"))).toBe(staffHref.broadcasts);
      expect(await requireStaff("outreach/events")).toMatchObject({ email: "jo@pauseai.uk" });
    } finally {
      requestHeaders.delete("x-staff-path");
      requestHeaders.delete("next-action");
    }
  });

  it("requireStaff counts the sessions open, and listSessions lists them, newest first, marking this one", async () => {
    const kept = await createSession("jo@pauseai.uk", true);
    await query("UPDATE staff_sessions SET created_at = now() - interval '1 day'");
    const token = await createSession("jo@pauseai.uk");
    const gone = await createSession("jo@pauseai.uk");
    await query(
      "UPDATE staff_sessions SET expires_at = now() - interval '1 minute' WHERE token_hash = encode(sha256($1::bytea), 'hex')",
      [gone],
    );
    await createSession("samuel.whitlock@pauseai.uk");
    requestCookies.set("staff_session", token);
    expect(await requireStaff("dashboard")).toMatchObject({ email: "jo@pauseai.uk", sessions: 2 });
    const sessions = await listSessions("jo@pauseai.uk", token);
    expect(sessions.map((s) => [s.remember, s.current])).toEqual([
      [false, true],
      [true, false],
    ]);
    expect(sessions[1].startedAt).toBeInstanceOf(Date);
    // Without a User-Agent, none is kept.
    expect(sessions.map((s) => s.userAgent)).toEqual([null, null]);
    expect(await listSessions("jo@pauseai.uk", kept)).toMatchObject([
      { current: false },
      { current: true, id: sessionId(kept) },
    ]);
    // Begun at the same moment, this one comes first, whatever the tokens.
    await query("UPDATE staff_sessions SET created_at = now()");
    for (const current of [token, kept]) {
      expect((await listSessions("jo@pauseai.uk", current)).map((s) => s.id)).toEqual([
        sessionId(current),
        sessionId(current === token ? kept : token),
      ]);
    }
    // Without a token, as an admin sees someone else's, none is this one, and the order is the tokens'.
    const theirs = await listSessions("jo@pauseai.uk");
    expect(theirs.map((s) => s.current)).toEqual([false, false]);
    expect(theirs.map((s) => s.id)).toEqual([sessionId(token), sessionId(kept)].sort());
    // Ending one: only your own, logged.
    expect(await endSession("samuel.whitlock@pauseai.uk", sessionId(kept))).toBe(false);
    expect(await endSession("Jo@pauseai.uk", sessionId(kept))).toBe(true);
    expect(await listSessions("jo@pauseai.uk", token)).toHaveLength(1);
    expect(await query("SELECT actor, details FROM audit_log WHERE action = 'end staff sessions'")).toEqual([
      { actor: "jo@pauseai.uk", details: { email: "jo@pauseai.uk", sessions: 1 } },
    ]);
  });

  it("keeps the User-Agent a session began with, cut to a length no browser's reaches", async () => {
    const firefox = "Mozilla/5.0 (X11; Linux x86_64; rv:131.0) Gecko/20100101 Firefox/131.0";
    const token = await createSession("jo@pauseai.uk", false, firefox);
    await createSession("jo@pauseai.uk", false, "x".repeat(2000));
    const agents = (await listSessions("jo@pauseai.uk", token)).map((s) => s.userAgent);
    expect(agents.sort()).toEqual(["x".repeat(512), firefox].sort());
  });

  it("requireStaff sends anyone else to the login page", async () => {
    expect(await expectRedirect(() => requireStaff("dashboard"))).toBe("/staff/login");
    requestCookies.set("staff_session", "made-up");
    expect(await expectRedirect(() => requireStaff("dashboard"))).toBe("/staff/login");
  });

  it("requireStaff sends someone whose session has ended to the login page, to come back to the page they asked for", async () => {
    requestCookies.set("staff_session", "ended");
    requestHeaders.set("x-staff-path", `${staffHref.campaign("letters")}?page=2`);
    try {
      expect(await expectRedirect(() => requireStaff("dashboard"))).toBe(
        "/staff/login?next=%2Fstaff%2Fsupporters%2Fcampaigns%2Fletters%3Fpage%3D2",
      );
    } finally {
      requestHeaders.delete("x-staff-path");
    }
  });

  it("requireStaff times the request, by its page and whether a button asked", async () => {
    requestHeaders.set("x-staff-path", staffHref.supporter(1));
    try {
      await expectRedirect(() => requireStaff("dashboard"));
      expect(vi.mocked(logTiming)).toHaveBeenLastCalledWith(staffHref.supporter(1));
      requestHeaders.set("next-action", "abc123");
      await expectRedirect(() => requireStaff("dashboard"));
      expect(vi.mocked(logTiming)).toHaveBeenLastCalledWith(`${staffHref.supporter(1)} (a button)`);
    } finally {
      requestHeaders.delete("x-staff-path");
      requestHeaders.delete("next-action");
    }
  });
});
