import { gzipSync } from "node:zlib";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { query } from "@/lib/server/db.server";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { server } from "@/tests/fixtures/msw";
import { copyAnswered, dealWithReply, keepBroadcastReply, repliesTo } from "./replies.server";
import { saveLetterReply } from "@/lib/server/outside-services/blobs.server";
import type { GmailMessageHeaders } from "@/lib/server/outside-services/gmail.server";

const JO = "jo@pauseai.uk";

/** A copy of a newsletter to Jane, sent with Message-ID copy-1@pauseai.uk; its ID. */
async function copy(topics = ["newsletter", "events"]): Promise<number> {
  const { id: mailing } = await addRow("mailings", {
    title: "",
    topic: "newsletter",
    filter: {},
    body: {},
    created_by: "staff@pauseai.uk",
  });
  const { id } = await addRow("broadcast_messages", {
    mailing_id: mailing,
    rfc_message_id: "copy-1@pauseai.uk",
    topics,
  });
  // Its address, which a copy has only with a supporter.
  const { id: supporter } = await addRow("supporters", {});
  await query("UPDATE broadcast_messages SET supporter_id = $2, address = 'jane@example.com' WHERE id = $1", [
    id,
    supporter,
  ]);
  return id;
}

/** A reply kept as Gmail would bring it: its ID. */
async function reply(
  copyId: number,
  gmailId: string,
  automatic = false,
  text = "Please stop.\r\n\r\n> Our news",
): Promise<number> {
  const key = `${JO}/${gmailId}.eml.gz`;
  await saveLetterReply(
    key,
    gzipSync(Buffer.from(`Subject: Re: News\r\nContent-Type: text/plain\r\n\r\n${text}`, "latin1")),
  );
  const { id } = await addRow("broadcast_replies", {
    message_id: copyId,
    received_at: "2026-11-02T10:00:00Z",
    from_address: "jane@example.com",
    subject: "Re: News",
    account: JO,
    gmail_message_id: gmailId,
    gmail_thread_id: `thread-${gmailId}`,
    rfc_message_id: `${gmailId}@mail.example.com`,
    blob_key: key,
    automatic,
  });
  return id;
}

const headers = (fields: Record<string, string>): GmailMessageHeaders => ({
  id: "g1",
  threadId: "t1",
  labelIds: [],
  internalDate: String(Date.parse("2026-11-02T10:00:00Z")),
  headers: new Map(Object.entries(fields).map(([name, value]) => [name.toLowerCase(), value])),
});

beforeEach(() => {
  vi.stubEnv(
    "NETLIFY_BLOBS_CONTEXT",
    Buffer.from(JSON.stringify({ edgeURL: "https://blobs.fixture.invalid", siteID: "fixture", token: "t" })).toString(
      "base64",
    ),
  );
});
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("replies to broadcasts", () => {
  useTestDatabase();

  it("finds the copy a message answers by the Message-IDs it names, and none for none", async () => {
    const id = await copy();
    expect(await copyAnswered(headers({ "In-Reply-To": "<copy-1@pauseai.uk>" }))).toBe(id);
    expect(await copyAnswered(headers({ References: "<a@x> <copy-1@pauseai.uk>" }))).toBe(id);
    expect(await copyAnswered(headers({ "In-Reply-To": "<other@x>" }))).toBeUndefined();
    expect(await copyAnswered(headers({}))).toBeUndefined();
    // A reply to our answer to a reply joins the same copy.
    const answered = await reply(id, "g1");
    await addRow("broadcast_answers", {
      reply_id: answered,
      draft_id: sql("gen_random_uuid()"),
      sent_by: JO,
      body: {},
      sent_at: sql("now()"),
      rfc_message_id: "answer-1@pauseai.uk",
    });
    expect(await copyAnswered(headers({ "In-Reply-To": "<answer-1@pauseai.uk>" }))).toBe(id);
  });

  it("keeps a reply once", async () => {
    server.use(
      http.get("https://gmail.googleapis.com/gmail/v1/users/me/messages/:id", () =>
        HttpResponse.json({ raw: Buffer.from("Subject: Re\r\n\r\nHi").toString("base64url") }),
      ),
    );
    const id = await copy();
    const message = headers({ From: "Jane <jane@example.com>", "Message-ID": "<r1@mail.example.com>" });
    expect(await keepBroadcastReply(JO, "token", id, message)).toBe("reply");
    expect(await keepBroadcastReply(JO, "token", id, message)).toBe("already");
    // With its thread and Message-ID, which an answer joins and names; one without a Message-ID has none.
    expect(await keepBroadcastReply(JO, "token", id, { ...headers({}), id: "g2" })).toBe("reply");
    expect(await query("SELECT subject, gmail_thread_id, rfc_message_id FROM broadcast_replies ORDER BY id")).toEqual([
      { subject: "", gmail_thread_id: "t1", rfc_message_id: "r1@mail.example.com" },
      { subject: "", gmail_thread_id: "t1", rfc_message_id: null },
    ]);
  });

  it("gives each reply's words without what it quotes, and what staff made of it", async () => {
    const id = await copy();
    const waiting = await reply(id, "g1");
    await reply(id, "g2", true, "");
    expect(await repliesTo(id)).toEqual([
      expect.objectContaining({
        id: waiting,
        from: "jane@example.com",
        text: "Please stop.",
        automatic: false,
        outcome: null,
      }),
      expect.objectContaining({ automatic: true, text: "" }),
    ]);
  });

  it("records a reply as an opt-out of what its copy's link stops, or of all bulk email, or as nothing, once", async () => {
    const id = await copy();
    const first = await reply(id, "g1");
    const second = await reply(id, "g2");
    const third = await reply(id, "g3");
    const automatic = await reply(id, "g4", true);
    // On the live site, an opt-out of every bulk email takes the address off our Luma calendar.
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    vi.stubEnv("LUMA_API_KEY", "k");
    const removed: unknown[] = [];
    server.use(
      http.post("https://public-api.luma.com/v1/calendars/contacts/remove", async ({ request }) => {
        removed.push(await request.json());
        return HttpResponse.json({});
      }),
    );
    expect(await dealWithReply(first, "topics", JO)).toBe(true);
    expect(await dealWithReply(first, "nothing", JO)).toBe(false);
    expect(await dealWithReply(automatic, "nothing", JO)).toBe(false);
    expect(await dealWithReply(second, "bulk", "Sam@PauseAI.uk")).toBe(true);
    expect(await dealWithReply(third, "nothing", JO)).toBe(true);
    expect(await query("SELECT list, source, recorded_by, message_id::int AS copy FROM opt_outs ORDER BY id")).toEqual([
      // The copy went under the newsletter and events: PauseAI UK Updates is what its link stops.
      { list: "newsletter", source: "reply", recorded_by: JO, copy: id },
      { list: "bulk", source: "reply", recorded_by: "sam@pauseai.uk", copy: id },
    ]);
    expect(await query("SELECT outcome, dealt_by FROM broadcast_replies ORDER BY id")).toEqual([
      { outcome: "opted-out", dealt_by: JO },
      { outcome: "opted-out", dealt_by: "sam@pauseai.uk" },
      { outcome: "nothing", dealt_by: JO },
      { outcome: null, dealt_by: null },
    ]);
    expect(await query("SELECT details FROM audit_log WHERE action = 'deal with reply' ORDER BY id")).toEqual([
      { details: { replyId: first, outcome: "opted-out" } },
      { details: { replyId: second, outcome: "opted-out" } },
      { details: { replyId: third, outcome: "nothing" } },
    ]);
    const [{ address }] = await query<{ address: string }>("SELECT address FROM broadcast_messages WHERE id = $1", [
      id,
    ]);
    // For the second's every bulk email; not for the first, which leaves them on the calendar, nor the third.
    expect(removed).toEqual([{ email: address }]);
  });

  it("records with a reply those before it still waiting, but not automatic ones, nor any after it", async () => {
    const id = await copy();
    const before = await reply(id, "g1");
    const automatic = await reply(id, "g2", true);
    const latest = await reply(id, "g3");
    const after = await reply(id, "g4");
    expect(await dealWithReply(latest, "nothing", "Jo@PauseAI.uk")).toBe(true);
    const outcomes = await query<{ id: number; outcome: string | null; dealt_by: string | null }>(
      "SELECT id::int AS id, outcome, dealt_by FROM broadcast_replies ORDER BY id",
    );
    expect(outcomes).toEqual([
      { id: before, outcome: "nothing", dealt_by: JO },
      { id: automatic, outcome: null, dealt_by: null },
      { id: latest, outcome: "nothing", dealt_by: JO },
      { id: after, outcome: null, dealt_by: null },
    ]);
  });

  it("records an answered reply as an opt-out, but not as nothing to do", async () => {
    const id = await copy(["newsletter"]);
    const answered = await reply(id, "g1");
    await query("UPDATE broadcast_replies SET outcome = 'answered', dealt_by = $1, dealt_at = now()", [JO]);
    expect(await dealWithReply(answered, "nothing", JO)).toBe(false);
    expect(await dealWithReply(answered, "topics", JO)).toBe(true);
    expect(await query("SELECT outcome FROM broadcast_replies")).toEqual([{ outcome: "opted-out" }]);
  });

  it("records nothing for a reply to a copy whose address was erased", async () => {
    const id = await copy();
    const waiting = await reply(id, "g1");
    await query("UPDATE broadcast_messages SET supporter_id = NULL, address = NULL, merge_values = NULL");
    expect(await dealWithReply(waiting, "bulk", JO)).toBe(true);
    expect(await query("SELECT * FROM opt_outs")).toEqual([]);
  });
});

describeWithDatabase("replies to texts", () => {
  useTestDatabase();

  /** A text to Jane's number under events, and her reply to it by WhatsApp `ago` ago; the reply's ID. */
  async function textReply(ago: string): Promise<number> {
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
    const { id: copyId } = await addRow("broadcast_messages", {
      mailing_id: mailing,
      supporter_id: supporter,
      topics: ["events"],
      address: "+447700900123",
    });
    const { id } = await addRow("broadcast_replies", {
      message_id: copyId,
      received_at: sql(`now() - interval '${ago}'`),
      from_address: "+447700900123",
      subject: "",
      provider_message_id: `wamid.${copyId}`,
      body: "Please stop",
    });
    return id;
  }

  it("gives a text's words as kept, answerable only within a day, and taking an emoji only within 30 days, unless it's a reaction", async () => {
    const recent = await textReply("1 hour");
    const old = await textReply("2 days");
    const older = await textReply("31 days");
    const copyOf = async (id: number) =>
      (await query<{ copy: number }>("SELECT message_id::int AS copy FROM broadcast_replies WHERE id = $1", [id]))[0]
        .copy;
    expect(await repliesTo(await copyOf(recent))).toMatchObject([
      {
        id: recent,
        text: "Please stop",
        answerable: true,
        reactable: true,
        kind: null,
        reactionTo: null,
        removedAt: null,
      },
    ]);
    expect(await repliesTo(await copyOf(old))).toMatchObject([
      { id: old, text: "Please stop", answerable: false, reactable: true },
    ]);
    expect(await repliesTo(await copyOf(older))).toMatchObject([{ id: older, reactable: false }]);
    await query("UPDATE broadcast_replies SET kind = 'reaction', reaction_to = 'wamid.x' WHERE id = $1", [recent]);
    expect(await repliesTo(await copyOf(recent))).toMatchObject([{ id: recent, reactable: false }]);
    await query(
      "UPDATE broadcast_replies SET outcome = 'opted-out', dealt_by = 'jo@pauseai.uk', dealt_at = now() WHERE id = $1",
      [old],
    );
    expect(await repliesTo(await copyOf(old))).toMatchObject([{ id: old, reactable: false }]);
  });

  it("gives a text's reply that's more than words its kind, and a reaction what it's to and when it was removed", async () => {
    const id = await textReply("1 hour");
    const removed = new Date("2026-11-07T08:06:00Z");
    await query(
      "UPDATE broadcast_replies SET kind = 'reaction', body = '👍', reaction_to = 'wamid.out-1', removed_at = $2 WHERE id = $1",
      [id, removed],
    );
    const [{ copy }] = await query<{ copy: number }>(
      "SELECT message_id::int AS copy FROM broadcast_replies WHERE id = $1",
      [id],
    );
    expect(await repliesTo(copy)).toMatchObject([
      { id, text: "👍", kind: "reaction", reactionTo: "wamid.out-1", removedAt: removed },
    ]);
    // Only a reaction is to a message, or removed.
    await expect(query("UPDATE broadcast_replies SET kind = 'image' WHERE id = $1", [id])).rejects.toThrow(
      /broadcast_replies_reaction/,
    );
    await expect(query("UPDATE broadcast_replies SET kind = NULL WHERE id = $1", [id])).rejects.toThrow(
      /broadcast_replies_reaction/,
    );
  });

  it("records a text's reply as a stop of texts: of what it went under, or of every text", async () => {
    const one = await textReply("1 hour");
    expect(await dealWithReply(one, "topics", JO)).toBe(true);
    const every = await textReply("1 hour");
    expect(await dealWithReply(every, "bulk", JO)).toBe(true);
    expect(await query("SELECT list, way, source FROM opt_outs ORDER BY list")).toEqual([
      { list: "all", way: "text", source: "reply" },
      { list: "events", way: "text", source: "reply" },
    ]);
  });

  it("records every text as one stop of them all, which a later yes to a topic doesn't lift, as WhatsApp's own stop", async () => {
    const every = await textReply("1 hour");
    expect(await dealWithReply(every, "bulk", JO)).toBe(true);
    const [{ address }] = await query<{ address: string }>("SELECT address FROM opt_outs");
    await query(
      `INSERT INTO preference_choices (address, way, topic, wording, chosen_at)
       VALUES ($1, 'text', 'events', 'Text me about events', now() + interval '1 minute')`,
      [address],
    );
    expect(
      (await query<{ send: string }>("SELECT send FROM contact_permission('events', 'text', $1)", [address]))[0],
    ).toEqual({ send: "no" });
  });

  it("records a reply to an event message's text, which went under no topic, as a stop of Updates by text", async () => {
    const reply = await textReply("1 hour");
    await query("UPDATE broadcast_messages SET topics = '{}'");
    expect(await dealWithReply(reply, "topics", JO)).toBe(true);
    expect(await query("SELECT list, way FROM opt_outs")).toEqual([{ list: "newsletter", way: "text" }]);
  });
});
