import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { query } from "@/lib/server/db.server";
import { isBlocked, recordProblem } from "@/lib/email/email.server";
import { createSession } from "@/lib/accounts/auth.server";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectRedirect, requestCookies } from "@/tests/next-headers";
import { dismissNotificationNow, setErrorDoneNow, unblockAddress } from "./actions";

vi.mock("next/headers", () => import("@/tests/next-headers"));
// revalidatePath needs a Next request; here it only needs to have been asked.
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const statusCount = async () => (await query<{ n: number }>("SELECT count(*)::int AS n FROM ask_statuses"))[0].n;

describeWithDatabase("oversight's Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
    // The session made jo an account, with no permissions; they come per test.
  });
  afterEach(() => vi.unstubAllEnvs());

  it("change nothing without a session", async () => {
    await addTestPolitician();
    requestCookies.clear();
    const attempts = [
      () => unblockAddress(form({ address: "a@example.org", note: "" })),
      () => setErrorDoneNow(form({ id: "1", done: "yes" })),
      () => dismissNotificationNow(form({ id: "1" })),
    ];
    for (const attempt of attempts) expect(await expectRedirect(attempt)).toBe("/staff/login");
    expect(await statusCount()).toBe(0);
    expect(await query("SELECT name FROM notable_people")).toEqual([{ name: "Polly Placeholder" }]);
  });

  it("setErrorDoneNow marks an error done as the admin, back to the list, or to do again, staying, refreshing the errors pages", async () => {
    await query(
      "INSERT INTO errors_seen (key, kind, route, name, words, latest_words) VALUES ('k', 'route', '/api', 'Error', 'W', 'W')",
    );
    const done = () => query('SELECT done_by AS "doneBy", done_at IS NOT NULL AS "done" FROM errors_seen');
    const open = () => query("SELECT 1 FROM notifications WHERE kind = 'error-seen' AND ended_at IS NULL");
    // Without admin, nothing changes.
    expect(await expectRedirect(() => setErrorDoneNow(form({ id: "1", done: "yes" })))).toBe("/staff");
    await saveStaffAccount("jo@pauseai.uk", ["admin"], "test");
    // Which error is the form's own, so one that isn't an error's is thrown.
    await expect(setErrorDoneNow(form({ id: "x", done: "yes" }))).rejects.toThrow(`"id" isn't a row's ID`);
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(await expectRedirect(() => setErrorDoneNow(form({ id: "1", done: "yes" })))).toBe("/staff/errors");
    expect(await done()).toEqual([{ doneBy: "jo@pauseai.uk", done: true }]);
    // Done ends its notification; to do again opens it, with no email.
    expect(await open()).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff/errors", "layout");
    expect(await setErrorDoneNow(form({ id: "1", done: "" }))).toEqual({ ok: true });
    expect(await done()).toEqual([{ doneBy: null, done: false }]);
    expect(await open()).toHaveLength(1);
    expect(await query("SELECT 1 FROM notification_sends")).toEqual([]);
  });

  it("unblockAddress unblocks an address, with the note, and refreshes every staff page", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
    await saveStaffAccount("jo@pauseai.uk", ["supporters"], "test");
    const bounce = { address: "a@example.org", messageId: null, kind: "hard" as const, reason: "", canReset: true };
    await recordProblem(bounce);
    // The address is the form's own, so one that isn't an address is thrown; the note is typed, so a blank one is refused.
    await expect(unblockAddress(form({ address: "nobody", note: "Fixed" }))).rejects.toThrow(
      `"address" isn't an address or a number`,
    );
    expect(await unblockAddress(form({ address: "A@example.org", note: " " }))).toEqual({
      ok: false,
      reason: "blank",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
    expect(await isBlocked("a@example.org")).toBe(true);
    expect(await unblockAddress(form({ address: "A@example.org", note: "Fixed" }))).toEqual({ ok: true });
    expect(await isBlocked("a@example.org")).toBe(false);
    expect(await query("SELECT actor, action, details FROM audit_log WHERE action = 'unblock address'")).toEqual([
      { actor: "jo@pauseai.uk", action: "unblock address", details: { address: "a@example.org", note: "Fixed" } },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    // Unblocked already, as when someone else got there first: done, with the pages shown as they are.
    revalidatePath.mockClear();
    expect(await unblockAddress(form({ address: "a@example.org", note: "Fixed again" }))).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("unblockAddress unblocks only a politician's address without supporters, and throws on any other", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
    await addTestPolitician({ email: "Polly@example.org" });
    for (const address of ["polly@example.org", "jane@example.com"]) {
      await recordProblem({ address, messageId: null, kind: "hard", reason: "", canReset: true });
    }
    expect(await unblockAddress(form({ address: "polly@example.org", note: "Fixed" }))).toEqual({ ok: true });
    await expect(unblockAddress(form({ address: "jane@example.com", note: "Fixed" }))).rejects.toThrow(
      "by someone who can't see supporters",
    );
    expect(await isBlocked("polly@example.org")).toBe(false);
    expect(await isBlocked("jane@example.com")).toBe(true);
  });

  it("unblockAddress fails, leaving the address blocked, if Postmark can't be reached", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
    await saveStaffAccount("jo@pauseai.uk", ["supporters"], "test");
    server.use(
      http.post("https://api.postmarkapp.com/message-streams/*", () => new HttpResponse(null, { status: 500 })),
    );
    await recordProblem({ address: "a@example.org", messageId: null, kind: "hard", reason: "", canReset: true });
    // Thrown, so the staff member sees it failed, and it's kept as an error.
    await expect(unblockAddress(form({ address: "a@example.org", note: "Fixed" }))).rejects.toThrow(
      "Postmark refused to unsuppress the address: 500",
    );
    expect(await isBlocked("a@example.org")).toBe(true);
  });

  it("dismisses news for everyone, showing the pages afresh; refuses it dismissed already; throws on a form without its ID", async () => {
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO notifications (kind, facts) VALUES ('letters-not-understood', '{"job": "read-gmail"}') RETURNING id::int AS id`,
    );
    await expect(dismissNotificationNow(form({}))).rejects.toThrow(/"id" isn't a row's ID/);
    expect(await dismissNotificationNow(form({ id: String(id) }))).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await dismissNotificationNow(form({ id: String(id) }))).toEqual({ ok: false, reason: "gone" });
  });
});
