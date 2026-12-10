import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { sql } from "@/tests/build";
import { addRow, connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { query } from "@/lib/server/db.server";
import { dismiss, stripsOf, sweepNotifications } from "@/lib/email/notify.server";
import { reportUnmatchedMail, unmatchedMail } from "./unmatched-notifications.server";
import { inRun } from "@/lib/server/run-store.server";
import { outsideId } from "@/lib/problems";
import { letterProblems, lettersCopy } from "./copy";

const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
const POLICY = "policy@pauseai.uk";
const words = lettersCopy.oneOff.unmatchedAlert;

/** The fake Gmail's messages in the policy inbox, each by its ID, with its sender and subject if it has them. */
function gmail(messages: Record<string, { from?: string; subject?: string }>) {
  server.use(
    http.get(`${GMAIL}/messages/:id`, ({ params }) => {
      const id = String(params.id);
      const message = messages[id];
      if (!message) return new HttpResponse("{}", { status: 404 });
      const headers = [
        ...(message.from ? [{ name: "From", value: message.from }] : []),
        ...(message.subject ? [{ name: "Subject", value: message.subject }] : []),
      ];
      return HttpResponse.json({ id, threadId: "t", labelIds: [], internalDate: "1", payload: { headers } });
    }),
  );
}

/** Mail that matched nothing, found `ago` minutes ago, with the sender and subject kept of it, if any. */
const add = (id: string, ago = 0, kept: { sender?: string; subject?: string } = {}) =>
  addRow("unmatched_mail", {
    account: POLICY,
    gmail_message_id: id,
    found_at: sql(`now() - ${ago} * interval '1 minute'`),
    ...kept,
  });

/** A message's line in the email, with its link in Gmail. */
const emailLine = (sender: string, subject: string, id: string) =>
  `- ${words.line(sender, subject)} https://mail.google.com/mail/?authuser=policy%40pauseai.uk#all/${id}`;

/** The open notifications of mail that matched nothing, by how many messages each counts. */
const open = () =>
  query<{ id: number; messages: number }>(
    `SELECT id::int AS id, (facts->>'messages')::int AS messages FROM notifications
     WHERE kind = 'unmatched-mail' AND ended_at IS NULL ORDER BY id`,
  );

describeWithDatabase("mail that matched nothing, as a notification", () => {
  useTestDatabase();
  beforeEach(() => connectTestGmail(POLICY));
  afterEach(() => vi.unstubAllEnvs());

  it("opens one, emailed once with each message by its kept sender and subject, read from Gmail for one without", async () => {
    const sent = await notifications();
    await add("r1", 2, { sender: "sue@example.com", subject: "Hiring?" });
    await add("r2", 1);
    gmail({ r2: { from: "Al <AL@example.org>" } });
    expect(await reportUnmatchedMail()).toBe(2);
    expect(sent).toHaveLength(1);
    expect(sent[0].Subject).toContain(words.title);
    expect(sent[0].TextBody).toContain(words.detail);
    expect(sent[0].TextBody).toContain(emailLine("sue@example.com", "Hiring?", "r1"));
    // Read from Gmail, it's kept by its address, and an empty subject as none.
    expect(sent[0].TextBody).toContain(emailLine("al@example.org", "", "r2"));
    // No button: each message's link is what it needs.
    expect(sent[0].TextBody).not.toContain("#inbox");
    expect(await open()).toEqual([{ id: expect.any(Number), messages: 2 }]);
    // Nothing new, nothing added.
    expect(await reportUnmatchedMail()).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it("counts more into the one open without emailing again, and after Dismiss, forgets its mail's senders and subjects and opens one of the new alone", async () => {
    const sent = await notifications();
    await add("r1", 0, { sender: "a@example.org", subject: "One" });
    await reportUnmatchedMail();
    await add("r2", 0, { sender: "b@example.org", subject: "Two" });
    expect(await reportUnmatchedMail()).toBe(1);
    expect(sent).toHaveLength(1);
    const [{ id }] = await open();
    expect(await open()).toEqual([{ id, messages: 2 }]);
    // News, which the sweep leaves open, and its mail's senders with it.
    await sweepNotifications([unmatchedMail], undefined);
    expect(await open()).toHaveLength(1);
    expect(await query("SELECT count(*)::int AS n FROM unmatched_mail WHERE sender IS NOT NULL")).toEqual([{ n: 2 }]);
    expect(await dismiss(id, POLICY, () => true)).toBe(true);
    await add("r3", 0, { sender: "c@example.org", subject: "Three" });
    await reportUnmatchedMail();
    expect(await open()).toEqual([{ id: expect.any(Number), messages: 1 }]);
    expect(sent).toHaveLength(2);
    expect(sent[1].TextBody).toContain('c@example.org: "Three"');
    expect(sent[1].TextBody).not.toContain("One");
    await sweepNotifications([unmatchedMail], undefined);
    expect(
      await query("SELECT gmail_message_id AS id, sender, subject FROM unmatched_mail ORDER BY gmail_message_id"),
    ).toEqual([
      { id: "r1", sender: null, subject: null },
      { id: "r2", sender: null, subject: null },
      { id: "r3", sender: "c@example.org", subject: "Three" },
    ]);
  });

  it("lists at most so many, saying how many more, and leaves out what's gone from Gmail", async () => {
    const sent = await notifications();
    await query(
      `INSERT INTO unmatched_mail (account, gmail_message_id, found_at, sender, subject)
       SELECT $1, 'm' || n, now() - n * interval '1 minute', 'p' || n || '@example.org', 'Hi' FROM generate_series(1, 102) n`,
      [POLICY],
    );
    expect(await reportUnmatchedMail()).toBe(102);
    expect(sent[0].TextBody).toContain(words.more(2));
    // The oldest first: m102 is the oldest.
    expect(sent[0].TextBody).toContain("p102@example.org");
    expect(sent[0].TextBody).not.toContain("p1@example.org:");
    await dismiss((await open())[0].id, POLICY, () => true);
    gmail({});
    await add("gone");
    await reportUnmatchedMail();
    expect(sent[1].TextBody).not.toContain("gone");
    expect(sent[1].TextBody).not.toContain(words.more(0));
  });

  it("reports mail it can't read from Gmail, as with the mailbox disconnected, and carries on", async () => {
    await notifications();
    await add("r1", 0, { sender: "a@example.org", subject: "Hello" });
    await reportUnmatchedMail();
    await add("r2");
    await query("UPDATE unmatched_mail SET reported_at = now() WHERE reported_at IS NULL");
    await query("UPDATE staff_accounts SET gmail_token = NULL, gmail_connected_at = NULL, gmail_history_id = NULL");
    const problems = await inRun(async (run) => {
      await sweepNotifications([unmatchedMail], undefined);
      return run.problems.map((p) => p.code);
    });
    expect(problems).toEqual([letterProblems.unreadable({ message: outsideId("r2") }).code]);
    const [strip] = await stripsOf({ kinds: [unmatchedMail] }, "jo@pauseai.uk");
    expect(strip.messages).toHaveLength(1);
  });

  it("shows a strip listing its messages, with no button, and none once its mail is gone", async () => {
    await notifications();
    await add("r1", 0, { sender: "a@example.org", subject: "Hello" });
    await reportUnmatchedMail();
    const [strip] = await stripsOf({ kinds: [unmatchedMail] }, "jo@pauseai.uk");
    expect(strip).toEqual(
      expect.objectContaining({
        title: words.title,
        detail: words.detail,
        messages: [{ words: words.line("a@example.org", "Hello"), account: POLICY, gmailMessageId: "r1" }],
        count: 1,
      }),
    );
    expect(strip).not.toHaveProperty("href");
    expect(strip).not.toHaveProperty("more");
    await query("DELETE FROM unmatched_mail");
    expect(await stripsOf({ kinds: [unmatchedMail] }, "jo@pauseai.uk")).toEqual([]);
  });
});
