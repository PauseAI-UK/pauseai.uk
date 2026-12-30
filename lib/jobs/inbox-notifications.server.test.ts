import { staffHref } from "@/lib/staff-links";
import { afterEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { notifications } from "@/tests/notifications";
import { addStaff, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { addressBlocked } from "@/lib/email/address-notifications.server";
import { sweepNotifications } from "@/lib/email/notify.server";
import { dismiss, stripsOf } from "@/lib/notifications/records.server";
import { recordRun } from "@/lib/server/import-runs.server";
import { query } from "@/lib/server/db.server";
import { lettersCopy } from "@/lib/letters/copy";
import { lettersNotUnderstood, notifyNotUnderstood } from "./inbox-notifications.server";

const JO = "jo@pauseai.uk";
const LETTERS = "letters@pauseai.uk";

afterEach(() => vi.unstubAllEnvs());

/** A read of Gmail that left `messages` in the letters inbox it couldn't account for, and nothing in Jo's. */
const read = (messages: number) =>
  recordRun("read-gmail", "nightly", "ok", {
    accounts: [
      // An account read with nothing to tell of, which the email leaves out.
      { account: JO, replies: 0, autoReplies: 0, bounces: 0 },
      {
        account: LETTERS,
        replies: 0,
        autoReplies: 0,
        bounces: 0,
        notUnderstood: Array.from({ length: messages }, (_, i) => ({
          gmailMessageId: `m${i}`,
          from: "a@example.com",
          subject: "Hi",
          reason: "stranger" as const,
        })),
      },
    ],
  });

describeWithDatabase("mail in the letters inbox not understood", () => {
  useTestDatabase();

  it("opens news, emailed once and shown in red with each message and its link in Gmail, until someone dismisses it", async () => {
    vi.stubEnv("LETTERS_INBOX", LETTERS);
    const sent = await notifications();
    await addStaff(JO);
    await read(2);
    await notifyNotUnderstood();
    await notifyNotUnderstood();
    const words = lettersCopy.lettersInbox;
    expect(sent).toEqual([expect.objectContaining({ Subject: `${words.alert.title(LETTERS)} (2)` })]);
    expect(sent[0].TextBody).toContain(
      `- a@example.com, "Hi": ${words.reasons.stranger}. https://mail.google.com/mail/?authuser=letters%40pauseai.uk#all/m0`,
    );
    // No button: the list is what it's about, and no page lists it.
    expect(sent[0].TextBody).not.toContain(staffHref.scheduledJobs);
    const strips = await stripsOf({ kinds: [lettersNotUnderstood] }, JO);
    expect(strips).toEqual([
      expect.objectContaining({
        title: words.alert.title(LETTERS),
        detail: words.alert.detail,
        messages: [0, 1].map((i) => ({
          words: words.alert.line({ from: "a@example.com", subject: "Hi", why: words.reasons.stranger }),
          account: LETTERS,
          gmailMessageId: `m${i}`,
          readAgain: true,
        })),
        tone: "red",
        count: 2,
        news: true,
      }),
    ]);
    expect(strips[0]).not.toHaveProperty("href");
    // The sweep leaves news open: only Dismiss ends it, once, for everyone.
    await sweepNotifications([lettersNotUnderstood]);
    // Only someone who can open its part dismisses it.
    expect(await dismiss(strips[0].id, JO, () => false)).toBe(false);
    expect(await dismiss(strips[0].id, "Jo@PauseAI.uk", () => true)).toBe(true);
    expect(await dismiss(strips[0].id, JO, () => true)).toBe(false);
    expect(await query("SELECT ended_how, ended_by FROM notifications")).toEqual([
      { ended_how: "dismissed", ended_by: JO },
    ]);
  });

  it("sends nothing, and shows no strip, once no read has anything left to tell of", async () => {
    vi.stubEnv("LETTERS_INBOX", LETTERS);
    await notifications();
    // Postmark is down, so it waits to be sent again.
    server.use(
      http.post("https://api.postmarkapp.com/email", () => HttpResponse.json({ Message: "Down" }, { status: 500 }), {
        once: true,
      }),
    );
    await read(1);
    await notifyNotUnderstood();
    await query("DELETE FROM import_runs");
    const sent = await notifications();
    await sweepNotifications([lettersNotUnderstood]);
    expect(sent).toEqual([]);
    expect(await stripsOf({ kinds: [lettersNotUnderstood] }, JO)).toEqual([]);
  });

  it("has no words for an address that's no longer blocked", async () => {
    expect(
      await addressBlocked.look({
        id: 1,
        blockedAddress: "gone@example.org",
        mailingId: null,
        lumaEventId: null,
        gmailAccount: null,
        templateId: null,
        errorId: null,
        campaignSlug: null,
        conferenceId: null,
        facts: {},
      }),
    ).toBeNull();
  });
});
