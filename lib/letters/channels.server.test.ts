import { afterEach, expect, it, vi } from "vitest";
import { connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { LETTERS_INBOX, recordGmail, testProxy } from "@/tests/gmail-sends";
import { LETTERS_DAILY_LIMIT } from "./letters-inbox.server";
import { lettersInboxLeftToday, sendByLettersInbox, wentOnce, type UnsentMessage } from "./channels.server";

const MESSAGE_TO_POLLY = {
  from: { name: "Jo Staff", address: "jo@pauseai.uk" },
  to: { name: "Polly", address: "polly@example.org" },
  subject: "AI",
  html: "",
  text: "Hi",
  attachments: [],
};

it("says a message asked for once went only when it did, whatever became of one that didn't", () => {
  expect(wentOnce({ sent: true, id: "m1" })).toBe(true);
  const unsent: UnsentMessage[] = [
    { why: "blocked" },
    { why: "refused", detail: "No" },
    { why: "later", fixNeeded: false, detail: "Busy" },
    { why: "may-have-gone" },
    { why: "unreachable" },
    { why: "stopped" },
    { why: "held" },
  ];
  expect(unsent.map((each) => wentOnce({ sent: false, ...each }))).toEqual(unsent.map(() => false));
});

describeWithDatabase("sendByLettersInbox", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("sends from a supporter's proxy by the letters inbox, up to its own limit", async () => {
    await connectTestGmail(LETTERS_INBOX);
    const sent = recordGmail();
    const proxy = testProxy("jane.smith");
    const result = await sendByLettersInbox(
      { ...MESSAGE_TO_POLLY, from: { name: "Jane Smith", address: proxy } },
      "letter",
    );
    expect(result).toMatchObject({ sent: true });
    expect([sent[0].account, sent[0].headers.get("from"), sent[0].headers.get("to")]).toEqual([
      LETTERS_INBOX,
      `"Jane Smith (via PauseAI)" <${proxy}>`,
      '"Polly" <polly@example.org>',
    ]);
    expect(await query("SELECT purpose, letter_id, sender FROM sends JOIN email_sends ON send_id = id")).toEqual([
      { purpose: "letter", letter_id: null, sender: LETTERS_INBOX },
    ]);
    expect(await lettersInboxLeftToday()).toBe(LETTERS_DAILY_LIMIT - 1);
  });
});
