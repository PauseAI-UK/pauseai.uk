import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sql } from "@/tests/build";
import {
  addRow,
  addTestPolitician,
  connectTestGmail,
  describeWithDatabase,
  useTestDatabase,
  addEmailSends,
} from "@/tests/database";
import { query } from "@/lib/server/db.server";
import { parseMime } from "@/lib/email-parsing/mime.server";
import { messageContent } from "@/lib/letters/threads.server";
import { letterThread } from "./letter-thread.server";
import { wholeTextOf } from "@/lib/email-parsing/mime.server";
import { saveLetterReply } from "@/lib/server/outside-services/blobs.server";

const LETTER = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "Dear " },
        { type: "field", attrs: { field: "salutation" } },
      ],
    },
  ],
};

describeWithDatabase("a mailing's letter thread", () => {
  useTestDatabase();
  beforeEach(() => vi.stubEnv("DATA_FIXTURES", "1"));
  afterEach(() => vi.unstubAllEnvs());

  /** A mailing sent from Jo's Gmail, its letter to Polly, and the letter's ID; or with `imported`, one from Airtable. */
  async function letter(imported = false): Promise<{ mailing: number; letter: number }> {
    const polly = await addTestPolitician();
    const { id: mailing } = imported
      ? (await query<{ id: number }>("SELECT id::int AS id FROM mailings WHERE body IS NULL ORDER BY id LIMIT 1"))[0]
      : await addRow("mailings", {
          provider: "gmail",
          title: "AI",
          subject: "AI safety",
          audience: "politicians",
          filter: { list: "politicians", params: {} },
          body: LETTER,
          created_by: "jo@pauseai.uk",
          sent_from: "jo@pauseai.uk",
          from_name: "Jo Staff",
          due_at: sql("now()"),
          state: "sent",
        });
    const { id } = await addRow("letters", {
      kind: "pauseai",
      notable_person_id: polly,
      sent_at: "2026-11-02T10:00:00Z",
    });
    await addRow("letters_from_pauseai", {
      id,
      mailing_id: mailing,
      merge_values: imported ? null : { values: { salutation: "Ms Placeholder" }, meets: [] },
    });
    return { mailing, letter: id };
  }

  async function keep(letterId: number, key: string, raw: string | null, at: string, fromUs = false) {
    if (raw !== null) await saveLetterReply(key, gzipSync(Buffer.from(raw, "latin1")));
    await addRow("letter_replies", {
      letter_id: letterId,
      account: "jo@pauseai.uk",
      gmail_message_id: key,
      gmail_thread_id: "t1",
      from_address: "polly@example.org",
      from_name: "Polly",
      subject: "Re: AI safety",
      at,
      from_us: fromUs,
      blob_key: key,
      size: 1,
    });
  }

  it("gives the letter as it went, its Gmail thread, and each reply's text, oldest first", async () => {
    const { mailing, letter: id } = await letter();
    await addEmailSends({
      letter_id: id,
      address: "p@example.org",
      message_id: "g1",
      provider: "gmail",
      sender: "jo@pauseai.uk",
      gmail_thread_id: "thread-1",
    });
    await keep(
      id,
      "b.eml.gz",
      "Content-Type: text/html\r\n\r\n<p>Ours &amp; <b>yours</b></p><style>p{}</style>",
      "2026-11-03T10:00:00Z",
      true,
    );
    await keep(id, "a.eml.gz", "Subject: Re\r\n\r\nThanks,\r\nPolly\r\n", "2026-11-02T12:00:00Z");
    expect(await letterThread(mailing, id)).toEqual({
      approximate: false,
      mailingTitle: "AI",
      subject: "AI safety",
      to: { name: "Polly Placeholder", email: "polly.placeholder.mp@parliament.uk" },
      sentAt: new Date("2026-11-02T10:00:00Z"),
      letter: {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Dear " },
              { type: "text", text: "Ms Placeholder" },
            ],
          },
        ],
      },
      sentFrom: "jo@pauseai.uk",
      fromName: "Jo Staff",
      gmailThreadId: "thread-1",
      messages: [
        expect.objectContaining({ fromName: "Polly", fromUs: false, text: "Thanks,\nPolly" }),
        expect.objectContaining({ fromUs: true, text: "Ours & *yours*" }),
      ],
    });
    expect(await letterThread(mailing, id + 1)).toBeUndefined();
  });

  it("names a letter from a mailing with no From name by the Gmail's own name", async () => {
    const { mailing, letter: id } = await letter();
    await query("UPDATE mailings SET from_name = '' WHERE id = $1", [mailing]);
    expect(await letterThread(mailing, id)).toMatchObject({ fromName: null });
    await connectTestGmail("jo@pauseai.uk");
    await query("UPDATE gmail_connections SET name = 'Jo Gmail'");
    expect(await letterThread(mailing, id)).toMatchObject({ fromName: "Jo Gmail" });
  });

  it("gives a letter of its own its whole text, one rebuilt from quotes saying so, and reads a message's whole text", async () => {
    const { mailing, letter: id } = await letter(true);
    await query("UPDATE letters_from_pauseai SET own_text = $2 WHERE id = $1", [id, "Dear Polly,\n\nMy own words."]);
    const thread = await letterThread(mailing, id);
    expect(JSON.stringify(thread?.letter)).toContain("My own words.");
    expect(thread?.approximate).toBe(false);
    const whole = (raw: string) => wholeTextOf(parseMime(raw));
    expect(whole("Content-Type: text/plain\r\n\r\nHello\r\nthere\r\n")).toBe("Hello\nthere");
    expect(whole("Content-Type: text/html\r\n\r\n<p>Hello</p>")).toBe("Hello");
    expect(whole("Content-Type: application/pdf\r\n\r\n%PDF")).toBe("");
  });

  it("gives an imported letter no text, and a message with no text, or gone, none either", async () => {
    const { mailing, letter: id } = await letter(true);
    await keep(id, "gone.eml.gz", null, "2026-11-02T12:00:00Z");
    expect(await letterThread(mailing, id)).toMatchObject({
      letter: null,
      gmailThreadId: null,
      messages: [{ text: null }],
    });
    await saveLetterReply("pdf.eml.gz", gzipSync("Content-Type: application/pdf\r\n\r\n%PDF"));
    expect(await messageContent("pdf.eml.gz")).toEqual({
      text: null,
      quoted: "",
      cc: null,
      auto: false,
      whole: null,
      wrapped: true,
    });
    expect(await messageContent("never-kept.eml.gz")).toEqual({
      text: null,
      quoted: "",
      cc: null,
      auto: false,
      whole: null,
      wrapped: true,
    });
  });
});
