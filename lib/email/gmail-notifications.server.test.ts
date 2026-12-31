import { staffHref } from "@/lib/staff-links";
import { afterEach, expect, it, vi } from "vitest";
import { addStaff, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { ADMIN, notifications } from "@/tests/notifications";
import { query } from "@/lib/server/db.server";
import { gmailDisconnected, inboxDisconnected, notifyDisconnected } from "./gmail-notifications.server";
import { sweepNotifications } from "./notify.server";
import { stripsOf, waitingByPart } from "@/lib/notifications/records.server";
import { emailCopy } from "./copy";

afterEach(() => vi.unstubAllEnvs());

/** Each open notification's kind and Gmail. */
const open = () => query("SELECT kind, gmail_account FROM notifications WHERE ended_at IS NULL ORDER BY id");

describeWithDatabase("a Gmail disconnected", () => {
  useTestDatabase();

  it("is its own account's, or for the letters or policy inbox red on Scheduled jobs, until it's connected again", async () => {
    await notifications();
    vi.stubEnv("LETTERS_INBOX", "letters@pauseai.uk");
    vi.stubEnv("POLICY_INBOX", "policy@pauseai.uk");
    for (const account of ["al@pauseai.uk", "letters@pauseai.uk", "policy@pauseai.uk"]) {
      // An account Google has disconnected, as forgetting its Gmail leaves it.
      await addStaff(account);
      await notifyDisconnected(account);
    }
    expect(await open()).toEqual([
      { kind: "gmail-disconnected", gmail_account: "al@pauseai.uk" },
      { kind: "inbox-disconnected", gmail_account: "letters@pauseai.uk" },
      { kind: "inbox-disconnected", gmail_account: "policy@pauseai.uk" },
    ]);
    // Al's is theirs, beside their own page; the inboxes' are technical's, the admin's here, as nobody deals with it.
    expect(await waitingByPart("al@pauseai.uk")).toEqual({
      me: { yours: 1, others: 0 },
      "admin/scheduled-jobs": { yours: 0, others: 2 },
    });
    expect(await stripsOf({ kinds: [inboxDisconnected] }, "jo@pauseai.uk")).toEqual([
      expect.objectContaining({
        title: emailCopy.gmailDisconnected.title("letters@pauseai.uk"),
        detail: emailCopy.gmailDisconnected.detail(true),
        action: emailCopy.gmailDisconnected.action("letters@pauseai.uk"),
        href: staffHref.me,
        tone: "red",
        yours: false,
        // The admin's, not folded as the inbox account's.
        people: [{ email: ADMIN, why: "deals with", part: "admin/scheduled-jobs" }],
      }),
      expect.objectContaining({
        title: emailCopy.gmailDisconnected.title("policy@pauseai.uk"),
        detail: emailCopy.gmailDisconnected.detail(false),
      }),
    ]);
    // The letters inbox and Al connect theirs again: theirs end at the sweep, and the inbox's strip goes at once.
    await query(
      "INSERT INTO gmail_connections (email, token, history_id) VALUES ('al@pauseai.uk', 'x', '1'), ('letters@pauseai.uk', 'x', '1')",
    );
    expect((await stripsOf({ kinds: [inboxDisconnected] }, "jo@pauseai.uk")).length).toBe(1);
    await sweepNotifications([gmailDisconnected, inboxDisconnected]);
    expect(await open()).toEqual([{ kind: "inbox-disconnected", gmail_account: "policy@pauseai.uk" }]);
  });
});
