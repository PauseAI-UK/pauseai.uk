import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { sql } from "@/tests/build";
import { addRow, connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { query } from "@/lib/server/db.server";
import { dismiss, stripsOf, sweepNotifications } from "@/lib/email/notify.server";
import { reportUnmatchedMail, unmatchedMail } from "./unmatched-notifications.server";
import { lettersCopy } from "./copy";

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

/** Mail that matched nothing, found `ago` minutes ago. */
const add = (id: string, ago = 0) =>
  addRow("unmatched_mail", {
    account: POLICY,
    gmail_message_id: id,
    found_at: sql(`now() - ${ago} * interval '1 minute'`),
  });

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

  it("opens one, emailed with each message by sender and subject and a link to it, once", async () => {
    const sent = await notifications();
    await add("r1", 2);
    await add("r2", 1);
    gmail({ r1: { from: "Sue <sue@example.com>", subject: "Hiring?" }, r2: {} });
    expect(await reportUnmatchedMail()).toBe(2);
    expect(sent).toHaveLength(1);
    expect(sent[0].Subject).toContain(words.title);
    expect(sent[0].TextBody).toContain(words.detail);
    expect(sent[0].TextBody).toContain(
      words.line(
        "Sue <sue@example.com>",
        "Hiring?",
        "https://mail.google.com/mail/?authuser=policy%40pauseai.uk#all/r1",
      ),
    );
    // One with no sender or subject is listed all the same.
    expect(sent[0].TextBody).toContain(
      words.line("", "", "https://mail.google.com/mail/?authuser=policy%40pauseai.uk#all/r2"),
    );
    expect(sent[0].TextBody).toContain(
      `${words.action}: https://mail.google.com/mail/?authuser=policy%40pauseai.uk#inbox`,
    );
    expect(await open()).toEqual([{ id: expect.any(Number), messages: 2 }]);
    // Nothing new, nothing added.
    expect(await reportUnmatchedMail()).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it("counts more into the one open without emailing again, and after Dismiss opens one of the new alone", async () => {
    const sent = await notifications();
    await add("r1");
    gmail({ r1: { from: "a@example.org", subject: "One" }, r2: { from: "b@example.org", subject: "Two" } });
    await reportUnmatchedMail();
    await add("r2");
    expect(await reportUnmatchedMail()).toBe(1);
    expect(sent).toHaveLength(1);
    const [{ id }] = await open();
    expect(await open()).toEqual([{ id, messages: 2 }]);
    // News, which the sweep leaves open.
    await sweepNotifications([unmatchedMail], undefined);
    expect(await open()).toHaveLength(1);
    expect(await dismiss(id, POLICY, () => true)).toBe(true);
    await add("r3");
    gmail({ r3: { from: "c@example.org", subject: "Three" } });
    await reportUnmatchedMail();
    expect(await open()).toEqual([{ id: expect.any(Number), messages: 1 }]);
    expect(sent).toHaveLength(2);
    expect(sent[1].TextBody).toContain("c@example.org: Three");
    expect(sent[1].TextBody).not.toContain("One");
  });

  it("lists at most so many, saying how many more, and leaves out what's gone from Gmail", async () => {
    const sent = await notifications();
    await query(
      `INSERT INTO unmatched_mail (account, gmail_message_id, found_at)
       SELECT $1, 'm' || n, now() - n * interval '1 minute' FROM generate_series(1, 102) n`,
      [POLICY],
    );
    gmail(Object.fromEntries(Array.from({ length: 102 }, (_, n) => [`m${n + 1}`, { from: `p${n + 1}@example.org` }])));
    expect(await reportUnmatchedMail()).toBe(102);
    expect(sent[0].TextBody).toContain(words.more(2));
    // The oldest first: m102 is the oldest.
    expect(sent[0].TextBody).toContain("p102@example.org");
    expect(sent[0].TextBody).not.toContain("p1@example.org:");
    await dismiss((await open())[0].id, POLICY, () => true);
    await add("gone");
    await reportUnmatchedMail();
    expect(sent[1].TextBody).not.toContain("gone");
  });

  it("shows a strip without its messages, and none once its mail is gone", async () => {
    await notifications();
    await add("r1");
    gmail({ r1: { from: "a@example.org", subject: "Secret subject" } });
    await reportUnmatchedMail();
    const [strip] = await stripsOf({ kinds: [unmatchedMail] }, "jo@pauseai.uk");
    expect(strip).toEqual(
      expect.objectContaining({
        title: words.title,
        detail: words.detail,
        action: words.action,
        href: "https://mail.google.com/mail/?authuser=policy%40pauseai.uk#inbox",
        count: 1,
      }),
    );
    expect(JSON.stringify(strip)).not.toContain("Secret subject");
    await query("DELETE FROM unmatched_mail");
    expect(await stripsOf({ kinds: [unmatchedMail] }, "jo@pauseai.uk")).toEqual([]);
  });
});
