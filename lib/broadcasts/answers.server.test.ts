import { afterEach, expect, it, vi } from "vitest";
import { broadcastProblems } from "./copy";
import { http, HttpResponse } from "msw";
import {
  addRow,
  addRows,
  connectTestGmail,
  describeWithDatabase,
  refuseWrites,
  useTestDatabase,
} from "@/tests/database";
import { sql } from "@/tests/build";
import { server } from "@/tests/fixtures/msw";
import { query } from "@/lib/server/db.server";
import { answerReply, answersTo, keepGmailAnswer, reactionsTo, reactToReply } from "./answers.server";
import { recordProblem } from "@/lib/email/email.server";

const HELLO = "hello@pauseai.uk";
const JO = "jo@pauseai.uk";
const SEND = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
const DRAFT = "6f1c2a0e-5b7d-4c1e-9a3f-2d8e4b6c0a11";
const words = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const textOf = words;

/** A copy of a broadcast from PauseAI UK at hello@, and Jane's reply to it, with the Message-IDs given; the copy's and reply's IDs. */
async function replied({
  copyMessageId = "copy-1@pauseai.uk" as string | null,
  replyMessageId = "reply-1@mail.example.com" as string | null,
  automatic = false,
} = {}): Promise<{ copy: number; reply: number }> {
  const { id: mailing } = await addRow("mailings", {
    title: "News",
    subject: "News",
    topic: "newsletter",
    filter: { list: "supporters", params: {} },
    body: { type: "doc", content: [] },
    created_by: JO,
    sent_from: HELLO,
    from_name: "PauseAI UK",
    due_at: sql("now()"),
    state: "sent",
  });
  const { id: supporter } = await addRow("supporters", {});
  const { id: copy } = await addRow("broadcast_messages", {
    mailing_id: mailing,
    supporter_id: supporter,
    rfc_message_id: copyMessageId,
    topics: ["newsletter"],
    address: "jane@example.com",
  });
  const { id: reply } = await addRow("broadcast_replies", {
    message_id: copy,
    received_at: sql("now()"),
    from_address: "jane@example.com",
    subject: "Re: News",
    account: HELLO,
    gmail_message_id: "g-reply",
    gmail_thread_id: "t-reply",
    rfc_message_id: replyMessageId,
    blob_key: "k",
    automatic,
  });
  return { copy, reply };
}

/** Gmail taking each send, the first as g-answer, then g-answer-2 and on, in the reply's thread: what each send asked for. */
function gmailTakes(): { raw: string; threadId?: string }[] {
  const sends: { raw: string; threadId?: string }[] = [];
  server.use(
    http.post(SEND, async ({ request }) => {
      const body = (await request.json()) as { raw: string; threadId?: string };
      sends.push({ raw: Buffer.from(body.raw, "base64url").toString(), threadId: body.threadId });
      const id = sends.length === 1 ? "g-answer" : `g-answer-${sends.length}`;
      return HttpResponse.json({ id, threadId: body.threadId });
    }),
  );
  return sends;
}

describeWithDatabase("answers to replies", () => {
  useTestDatabase();

  it("go by Gmail from the mailbox the reply came to, in its thread, naming our email and the reply", async () => {
    await connectTestGmail(HELLO);
    await addRow("staff_accounts", { email: JO });
    const sends = gmailTakes();
    const { copy, reply } = await replied();
    await query(`UPDATE broadcast_messages SET merge_values = '{"name": "Smith, Jane"}'`);
    expect(await answerReply(reply, DRAFT, words("Thanks, Jane."), "Jo@PauseAI.uk")).toEqual({ sent: true });
    // Answering starts Jo watching the broadcast.
    expect(await query("SELECT email, why FROM watchers")).toEqual([{ email: JO, why: "answered" }]);
    expect(sends).toHaveLength(1);
    expect(sends[0].threadId).toBe("t-reply");
    expect(sends[0].raw).toContain('From: "PauseAI UK" <hello@pauseai.uk>');
    // To them by name, as their copy had it, quoted, so its comma doesn't read as two addresses.
    expect(sends[0].raw).toContain('To: "Smith, Jane" <jane@example.com>');
    expect(sends[0].raw).toContain("Subject: Re: News");
    expect(sends[0].raw).toContain("In-Reply-To: <reply-1@mail.example.com>");
    expect(sends[0].raw).toContain("References: <copy-1@pauseai.uk> <reply-1@mail.example.com>");
    expect(
      await query("SELECT s.purpose, x.sender, s.address FROM sends s JOIN email_sends x ON x.send_id = s.id"),
    ).toEqual([{ purpose: "broadcast-answer", sender: HELLO, address: "jane@example.com" }]);
    // Sent, it settles the reply, and is shown in the thread.
    expect(await query("SELECT outcome, dealt_by FROM broadcast_replies")).toEqual([
      { outcome: "answered", dealt_by: JO },
    ]);
    expect(await answersTo(copy)).toEqual([
      {
        id: expect.any(Number),
        replyId: reply,
        sentBy: JO,
        sentAt: expect.any(Date),
        body: words("Thanks, Jane."),
        // Gmail's ID for it, as it went by Gmail.
        providerId: "g-answer",
        fromGmail: false,
        events: [],
      },
    ]);
    expect(await query("SELECT gmail_message_id, rfc_message_id IS NOT NULL AS named FROM broadcast_answers")).toEqual([
      { gmail_message_id: "g-answer", named: true },
    ]);
    expect(await query("SELECT details FROM audit_log WHERE action = 'answer reply'")).toEqual([
      { details: { replyId: reply, answerId: expect.any(Number) } },
    ]);
  });

  it("go once for each draft, however often Send is pressed", async () => {
    await connectTestGmail(HELLO);
    const sends = gmailTakes();
    const { reply } = await replied();
    expect(await answerReply(reply, DRAFT, words("Hi"), JO)).toEqual({ sent: true });
    expect(await answerReply(reply, DRAFT, words("Hi"), JO)).toEqual({ sent: true });
    expect(sends).toHaveLength(1);
  });

  it("name what they can when the copy or the reply had no Message-ID, and nothing when neither had", async () => {
    await connectTestGmail(HELLO);
    const sends = gmailTakes();
    const { reply } = await replied({ replyMessageId: null });
    await answerReply(reply, DRAFT, words("Hi"), JO);
    expect(sends[0].raw).toContain("In-Reply-To: <copy-1@pauseai.uk>");
    expect(sends[0].raw).toContain("References: <copy-1@pauseai.uk>\r\n");
    await query("DELETE FROM mailings");
    const bare = await replied({ copyMessageId: null, replyMessageId: null });
    await answerReply(bare.reply, "7f1c2a0e-5b7d-4c1e-9a3f-2d8e4b6c0a11", words("Hi"), JO);
    expect(sends[1].raw).not.toContain("In-Reply-To");
    expect(sends[1].raw).not.toContain("References");
  });

  it("leave a reply recorded as an opt-out as one, and settle one said to need nothing", async () => {
    await connectTestGmail(HELLO);
    gmailTakes();
    const { reply } = await replied();
    await query("UPDATE broadcast_replies SET outcome = 'opted-out', dealt_by = $1, dealt_at = now()", [JO]);
    await answerReply(reply, DRAFT, words("Done."), "sam@pauseai.uk");
    expect(await query("SELECT outcome, dealt_by FROM broadcast_replies")).toEqual([
      { outcome: "opted-out", dealt_by: JO },
    ]);
    await query("UPDATE broadcast_replies SET outcome = 'nothing'");
    await answerReply(reply, "7f1c2a0e-5b7d-4c1e-9a3f-2d8e4b6c0a11", words("And again."), "sam@pauseai.uk");
    expect(await query("SELECT outcome, dealt_by FROM broadcast_replies")).toEqual([
      { outcome: "answered", dealt_by: "sam@pauseai.uk" },
    ]);
  });

  it("settle, with their reply, those before it still waiting", async () => {
    await connectTestGmail(HELLO);
    gmailTakes();
    const { copy, reply } = await replied();
    await addRow("broadcast_replies", {
      message_id: copy,
      received_at: sql("now() - interval '1 hour'"),
      from_address: "jane@example.com",
      subject: "Re: News",
      account: HELLO,
      gmail_message_id: "g-before",
      gmail_thread_id: "t-reply",
      rfc_message_id: "b@x",
      blob_key: "k",
    });
    await answerReply(reply, DRAFT, words("Thanks."), JO);
    expect(await query("SELECT outcome, dealt_by FROM broadcast_replies ORDER BY received_at")).toEqual([
      { outcome: "answered", dealt_by: JO },
      { outcome: "answered", dealt_by: JO },
    ]);
  });

  it("are forgotten when something goes wrong before they go, and kept as they are once they went", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail(HELLO);
    const { reply } = await replied();
    // Gmail refusing it, then logging that failing: nothing went, so it can be sent again.
    server.use(http.post(SEND, () => HttpResponse.json({ error: { message: "no" } }, { status: 500 })));
    await refuseWrites("sends", "NEW.outcome = 'failed'", "INSERT");
    expect(await answerReply(reply, DRAFT, textOf("Hi"), JO)).toEqual({
      sent: false,
      reason: "failed",
    });
    expect(await query("SELECT * FROM broadcast_answers")).toEqual([]);
    expect(error.mock.calls.map(([what]) => what)).toContain(broadcastProblems.answerNotSentYet({ reply }).what);
    // It goes, but recording that fails: left sending, as its page says, never sent twice.
    gmailTakes();
    await refuseWrites("broadcast_answers", "NEW.status = 'sent'");
    expect(await answerReply(reply, DRAFT, textOf("Hi"), JO)).toEqual({ sent: true });
    expect(await query("SELECT status FROM broadcast_answers")).toEqual([{ status: "sending" }]);
    expect(error.mock.calls.map(([what]) => what)).toContain(broadcastProblems.answerSentUnrecorded({ reply }).what);
  });

  it("are kept, as sending, when their send broke off with no answer, so a second press sends nothing", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await connectTestGmail(HELLO);
    const { reply } = await replied();
    let asked = 0;
    server.use(
      http.post(SEND, () => {
        asked++;
        return HttpResponse.error();
      }),
    );
    await answerReply(reply, DRAFT, textOf("Hi"), JO);
    expect(await query("SELECT status FROM broadcast_answers")).toEqual([{ status: "sending" }]);
    expect(error.mock.calls.map(([what]) => what)).toContain(broadcastProblems.answerMayHaveGone({ reply }).what);
    await answerReply(reply, DRAFT, textOf("Hi"), JO);
    expect(asked).toBe(1);
    // The reply still waits, for whoever checks the mailbox's Sent mail.
    expect(await query("SELECT outcome FROM broadcast_replies")).toEqual([{ outcome: null }]);
  });

  it("aren't sent without words, to a reply that's gone or automatic, or kept when they don't go", async () => {
    await connectTestGmail(HELLO);
    const { reply } = await replied();
    expect(await answerReply(reply, DRAFT, words("  "), JO)).toEqual({ sent: false, reason: "blank" });
    expect(await answerReply(reply, DRAFT, { type: "nonsense" }, JO)).toEqual({ sent: false, reason: "blank" });
    expect(await answerReply(reply + 1, DRAFT, words("Hi"), JO)).toEqual({ sent: false, reason: "gone" });
    await query("UPDATE broadcast_replies SET automatic = true");
    expect(await answerReply(reply, DRAFT, words("Hi"), JO)).toEqual({ sent: false, reason: "gone" });
    await query("UPDATE broadcast_replies SET automatic = false");
    // Gmail refusing it: forgotten, so it can be sent again, and the reply still waits.
    server.use(http.post(SEND, () => HttpResponse.json({ error: { message: "no" } }, { status: 500 })));
    expect(await answerReply(reply, DRAFT, words("Hi"), JO)).toEqual({ sent: false, reason: "failed" });
    expect(await query("SELECT * FROM broadcast_answers")).toEqual([]);
    expect(await query("SELECT outcome FROM broadcast_replies")).toEqual([{ outcome: null }]);
    // A blocked address.
    await recordProblem({ address: "jane@example.com", messageId: null, kind: "hard", reason: "No", canReset: true });
    expect(await answerReply(reply, DRAFT, words("Hi"), JO)).toEqual({ sent: false, reason: "blocked" });
  });
});

describeWithDatabase("answers written in Gmail", () => {
  useTestDatabase();

  /** Our message g-ours in hello@'s Gmail, written at `at`, its whole text `raw`, as keepGmailAnswer is given it. */
  function ours(at: string, raw = "Subject: Re: News\r\n\r\nSee you there.\r\n\r\nOn Mon, Jane wrote:\r\n> When?") {
    server.use(
      http.get("https://gmail.googleapis.com/gmail/v1/users/me/messages/g-ours", () =>
        HttpResponse.json({ raw: Buffer.from(raw, "latin1").toString("base64url") }),
      ),
    );
    return {
      id: "g-ours",
      threadId: "t-reply",
      labelIds: [],
      internalDate: String(Date.parse(at)),
      headers: new Map([["message-id", "<ours@mail.gmail.com>"]]),
    };
  }

  /** Jane's reply, received at `at`. */
  async function janeAt(copy: number, id: string, at: string, outcome: string | null = null) {
    const { id: reply } = await addRow("broadcast_replies", {
      message_id: copy,
      received_at: at,
      from_address: "jane@example.com",
      subject: "Re: News",
      account: HELLO,
      gmail_message_id: id,
      gmail_thread_id: "t-reply",
      rfc_message_id: null,
      blob_key: "k",
      outcome,
      dealt_by: outcome === null ? null : "jo@pauseai.uk",
      dealt_at: outcome === null ? null : sql("now()"),
    });
    return reply;
  }

  it("are kept once, from the mailbox, to their latest reply before, settling it and those before it; a reply after waits", async () => {
    const { copy, reply: first } = await replied();
    await query("UPDATE broadcast_replies SET received_at = '2026-11-02T09:00:00Z'");
    const second = await janeAt(copy, "g-2", "2026-11-02T10:00:00Z");
    const later = await janeAt(copy, "g-3", "2026-11-02T12:00:00Z");
    expect(await keepGmailAnswer(HELLO, "token", copy, ours("2026-11-02T11:00:00Z"))).toBe(true);
    expect(await keepGmailAnswer(HELLO, "token", copy, ours("2026-11-02T11:00:00Z"))).toBe(false);
    expect(await answersTo(copy)).toEqual([
      {
        id: expect.any(Number),
        replyId: second,
        sentBy: HELLO,
        sentAt: new Date("2026-11-02T11:00:00Z"),
        // Its words, without what it quotes.
        body: words("See you there."),
        providerId: "g-ours",
        fromGmail: true,
        events: [],
      },
    ]);
    expect(await query("SELECT rfc_message_id FROM broadcast_answers")).toEqual([
      { rfc_message_id: "ours@mail.gmail.com" },
    ]);
    expect(
      await query<{ id: number; outcome: string | null; dealt_by: string | null }>(
        "SELECT id::int AS id, outcome, dealt_by FROM broadcast_replies ORDER BY id",
      ),
    ).toEqual([
      { id: first, outcome: "answered", dealt_by: HELLO },
      { id: second, outcome: "answered", dealt_by: HELLO },
      { id: later, outcome: null, dealt_by: null },
    ]);
  });

  it("leave a reply recorded already as it was, and aren't kept with nothing of theirs before them", async () => {
    const { copy, reply } = await replied();
    await query("UPDATE broadcast_replies SET received_at = '2026-11-02T09:00:00Z'");
    expect(await keepGmailAnswer(HELLO, "token", copy, ours("2026-11-02T08:00:00Z", "Subject: x\r\n\r\n"))).toBe(false);
    expect(await query("SELECT * FROM broadcast_answers")).toEqual([]);
    await query("UPDATE broadcast_replies SET outcome = 'opted-out', dealt_by = $1, dealt_at = now()", [JO]);
    // No text in it to read: kept with no words.
    const picture = "Content-Type: image/png\r\n\r\nPNG";
    expect(await keepGmailAnswer(HELLO, "token", copy, ours("2026-11-02T10:00:00Z", picture))).toBe(true);
    expect(await query("SELECT body FROM broadcast_answers")).toEqual([{ body: { type: "doc", content: [] } }]);
    expect(await query("SELECT id::int AS id, outcome FROM broadcast_replies")).toEqual([
      { id: reply, outcome: "opted-out" },
    ]);
  });
});

describeWithDatabase("answers to replies to texts", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  /** A text to Jane's number, and her reply to it by WhatsApp `ago` ago; the reply's ID. */
  async function textReplied(ago = "1 hour"): Promise<number> {
    const { id: mailing } = await addRow("mailings", {
      provider: "whatsapp",
      title: "News",
      subject: "",
      channel: "text",
      topic: "events",
      filter: { list: "supporters", params: {} },
      body: { type: "doc", content: [] },
      created_by: JO,
      sent_from: "+447700900000",
      from_name: "PauseAI UK",
      due_at: sql("now()"),
      state: "sent",
    });
    const { id: supporter } = await addRow("supporters", {});
    const { id: copy } = await addRow("broadcast_messages", {
      mailing_id: mailing,
      supporter_id: supporter,
      topics: ["events"],
      address: "+447700900123",
    });
    const { id: reply } = await addRow("broadcast_replies", {
      message_id: copy,
      received_at: sql(`now() - interval '${ago}'`),
      from_address: "+447700900123",
      subject: "",
      provider_message_id: `wamid.reply-${copy}`,
      body: "When is it?",
    });
    return reply;
  }

  /** WhatsApp taking each send, or refusing it; what each send asked for. */
  function whatsAppTakes(refuse = false): unknown[] {
    const sends: unknown[] = [];
    server.use(
      http.post(/graph\.facebook\.com\/.*\/messages$/, async ({ request }) => {
        sends.push(await request.json());
        return refuse
          ? HttpResponse.json({ error: { code: 131047, message: "Too late" } }, { status: 400 })
          : HttpResponse.json({ messages: [{ id: "wamid.answer" }] });
      }),
    );
    return sends;
  }

  const keys = () => {
    vi.stubEnv("WHATSAPP_TOKEN", "token");
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
  };

  it("go by WhatsApp, as words of our own, within a day of their reply", async () => {
    keys();
    const sends = whatsAppTakes();
    const reply = await textReplied();
    expect(await answerReply(reply, DRAFT, words("Saturday at 11."), JO)).toEqual({ sent: true });
    expect(sends).toEqual([
      expect.objectContaining({
        to: "447700900123",
        type: "text",
        text: { body: "Saturday at 11.", preview_url: false },
      }),
    ]);
    expect(
      await query(`SELECT a.status, s.message_id AS id, s.purpose, s.address, a.gmail_message_id AS gmail
                   FROM broadcast_answers a JOIN sends s ON s.broadcast_answer_id = a.id`),
    ).toEqual([
      { status: "sent", id: "wamid.answer", purpose: "broadcast-answer", address: "+447700900123", gmail: null },
    ]);
    expect(await query("SELECT outcome FROM broadcast_replies")).toEqual([{ outcome: "answered" }]);
  });

  it("come with what WhatsApp said became of each, newest first, and none of the copy's", async () => {
    keys();
    whatsAppTakes();
    const reply = await textReplied();
    await answerReply(reply, DRAFT, words("Saturday at 11."), JO);
    const [{ copy, send }] = await query<{ copy: number; send: number }>(
      `SELECT r.message_id::int AS copy, s.id::int AS send
       FROM broadcast_answers a JOIN broadcast_replies r ON r.id = a.reply_id JOIN sends s ON s.broadcast_answer_id = a.id`,
    );
    await addRows(
      "send_events",
      { send_id: send, kind: "delivered", at: "2026-11-02T10:00:00Z" },
      { send_id: send, kind: "read", at: "2026-11-02T10:05:00Z" },
    );
    await addRows("broadcast_message_events", { message_id: copy, kind: "replied", at: "2026-11-02T09:00:00Z" });
    expect((await answersTo(copy))[0].events).toEqual([
      { at: new Date("2026-11-02T10:05:00Z"), kind: "read", details: {} },
      { at: new Date("2026-11-02T10:00:00Z"), kind: "delivered", details: {} },
    ]);
  });

  it("aren't sent more than a day after their reply, nor where WhatsApp doesn't send, nor when it refuses", async () => {
    keys();
    const sends = whatsAppTakes(true);
    expect(await answerReply(await textReplied("25 hours"), DRAFT, words("Hi"), JO)).toEqual({
      sent: false,
      reason: "window",
    });
    expect(sends).toEqual([]);
    const reply = await textReplied();
    expect(await answerReply(reply, DRAFT, words("Hi"), JO)).toEqual({ sent: false, reason: "failed" });
    expect(sends).toHaveLength(1);
    vi.stubEnv("WHATSAPP_TOKEN", "");
    expect(await answerReply(reply, "6f1c2a0e-5b7d-4c1e-9a3f-2d8e4b6c0a12", words("Hi"), JO)).toEqual({
      sent: false,
      reason: "failed",
    });
    // Each that didn't go is forgotten, to send again.
    expect(await query("SELECT 1 FROM broadcast_answers")).toEqual([]);
  });

  it("are kept, as sending, when the send to WhatsApp broke off with no answer, so a second press sends nothing", async () => {
    keys();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const reply = await textReplied();
    // WhatsApp had the request when the connection broke, so it may have sent the words.
    let asked = 0;
    server.use(
      http.post(/graph\.facebook\.com\/.*\/messages$/, () => {
        asked++;
        return HttpResponse.error();
      }),
    );
    await answerReply(reply, DRAFT, words("Saturday at 11."), JO);
    expect(await query("SELECT status FROM broadcast_answers")).toEqual([{ status: "sending" }]);
    expect(error.mock.calls.map(([what]) => what)).toContain(broadcastProblems.answerMayHaveGone({ reply }).what);
    await answerReply(reply, DRAFT, words("Saturday at 11."), JO);
    expect(asked).toBe(1);
    error.mockRestore();
  });

  it("put an emoji on their message, settling it, one in place of another, and take ours away", async () => {
    keys();
    const sends = whatsAppTakes();
    // A reply to a text more than a day old still takes one.
    const reply = await textReplied("3 days");
    const [{ copy }] = await query<{ copy: number }>("SELECT message_id::int AS copy FROM broadcast_replies");
    expect(await reactToReply(reply, "👍", "Jo@PauseAI.uk")).toEqual({ sent: true });
    expect(sends).toEqual([
      expect.objectContaining({
        to: "447700900123",
        type: "reaction",
        reaction: { message_id: `wamid.reply-${copy}`, emoji: "👍" },
      }),
    ]);
    expect(await query("SELECT outcome, dealt_by FROM broadcast_replies")).toEqual([
      { outcome: "answered", dealt_by: JO },
    ]);
    expect(await reactToReply(reply, "❤️", JO)).toEqual({ sent: true });
    const reactions = await reactionsTo(copy);
    expect(reactions).toEqual([
      expect.objectContaining({ replyId: reply, emoji: "👍", sentBy: JO, removedAt: expect.any(Date), events: [] }),
      expect.objectContaining({ replyId: reply, emoji: "❤️", sentBy: JO, removedAt: null, sentAt: expect.any(Date) }),
    ]);
    // Not answers in words.
    expect(await answersTo(copy)).toEqual([]);
    expect(await reactToReply(reply, "", JO)).toEqual({ sent: true });
    expect(sends.at(-1)).toMatchObject({ reaction: { emoji: "" } });
    expect((await reactionsTo(copy)).map((reaction) => reaction.removedAt === null)).toEqual([false, false]);
    expect(await query("SELECT details FROM audit_log WHERE action = 'react to reply' ORDER BY id")).toEqual([
      { details: { replyId: reply, emoji: "👍" } },
      { details: { replyId: reply, emoji: "❤️" } },
      { details: { replyId: reply, emoji: "" } },
    ]);
  });

  it("leave an opt-out as one, and settle the replies before theirs", async () => {
    keys();
    whatsAppTakes();
    const reply = await textReplied();
    const [{ copy }] = await query<{ copy: number }>("SELECT message_id::int AS copy FROM broadcast_replies");
    const { id: earlier } = await addRow("broadcast_replies", {
      message_id: copy,
      received_at: sql("now() - interval '2 hours'"),
      from_address: "+447700900123",
      subject: "",
      provider_message_id: "wamid.earlier",
      body: "Hi",
    });
    await query("UPDATE broadcast_replies SET outcome = 'opted-out', dealt_by = $1, dealt_at = now() WHERE id = $2", [
      JO,
      reply,
    ]);
    await reactToReply(reply, "🙏", JO);
    expect(await query("SELECT id::int AS id, outcome FROM broadcast_replies ORDER BY received_at")).toEqual([
      { id: earlier, outcome: "answered" },
      { id: reply, outcome: "opted-out" },
    ]);
  });

  it("aren't put on a message more than 30 days old, a reaction, an email, nor as an emoji not offered, nor where WhatsApp refuses", async () => {
    keys();
    const sends = whatsAppTakes(true);
    expect(await reactToReply(await textReplied("31 days"), "👍", JO)).toEqual({ sent: false, reason: "gone" });
    const reply = await textReplied();
    expect(await reactToReply(reply, "🤖", JO)).toEqual({ sent: false, reason: "gone" });
    await query("UPDATE broadcast_replies SET kind = 'reaction', reaction_to = 'wamid.x' WHERE id = $1", [reply]);
    expect(await reactToReply(reply, "👍", JO)).toEqual({ sent: false, reason: "gone" });
    await query("UPDATE broadcast_replies SET kind = NULL, reaction_to = NULL WHERE id = $1", [reply]);
    expect(sends).toEqual([]);
    expect(await reactToReply(reply, "👍", JO)).toEqual({ sent: false, reason: "failed" });
    // Taking ours away, which WhatsApp refuses too, keeps nothing to forget.
    expect(await reactToReply(reply, "", JO)).toEqual({ sent: false, reason: "failed" });
    vi.stubEnv("WHATSAPP_TOKEN", "");
    expect(await reactToReply(reply, "👍", JO)).toEqual({ sent: false, reason: "failed" });
    expect(await query("SELECT 1 FROM broadcast_answers")).toEqual([]);
    expect(await query("SELECT outcome FROM broadcast_replies WHERE id = $1", [reply])).toEqual([{ outcome: null }]);
  });
});

describeWithDatabase("emoji on replies to emails", () => {
  useTestDatabase();

  it("can't be put there", async () => {
    const { reply } = await replied();
    expect(await reactToReply(reply, "👍", JO)).toEqual({ sent: false, reason: "gone" });
  });
});
