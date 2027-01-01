import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { query } from "@/lib/server/db.server";
import { newNumberLink } from "@/lib/supporters/preference-links.server";
import { SITE_ACTOR } from "./broadcasts";
import { stopAnswer } from "./text-reports.server";
import { addFollower, addTemplate, variantsOf } from "@/tests/broadcast-fixtures";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql, type Row } from "@/tests/build";
import { copyHistory } from "./copy-events";
import { server } from "@/tests/fixtures/msw";
import { notifications, type Notification } from "@/tests/notifications";
import { createBroadcastDraft } from "./new-draft.server";
import { linkPage } from "@/lib/supporters/email-settings.server";
import { WHATSAPP_SHAPES } from "./whatsapp-payloads.server";
import { whatsAppApplied, whatsAppChanges, whatsAppHandlers } from "./whatsapp-webhooks.server";
import { webhookRoute, WHOSE_ADDRESS } from "@/lib/server/webhook-route.server";
import { broadcastProblems, broadcastsCopy } from "./copy";

// The link a stop's answer gives, which a test has fail once to stand for anything in its answer that breaks.
vi.mock("@/lib/supporters/preference-links.server", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/supporters/preference-links.server")>();
  return { ...real, newNumberLink: vi.fn(real.newNumberLink) };
});

/** The webhook's route (app/api/whatsapp/route.ts), but for who may call it. */
const route = webhookRoute({
  from: "WhatsApp",
  service: "whatsapp",
  verify: () => ({ organisation: WHOSE_ADDRESS }),
  id: null,
  body: "json",
  events: whatsAppChanges,
  shapes: WHATSAPP_SHAPES,
  handlers: whatsAppHandlers,
  problems: { unreadable: broadcastProblems.whatsAppWebhookNotRecorded() },
  answer: whatsAppApplied,
});

/** Sends the route a webhook's body. How many things it changed. */
async function recordWhatsAppWebhook(body: object): Promise<number> {
  const request = new Request("https://pauseai.uk/api/whatsapp", { method: "POST", body: JSON.stringify(body) });
  return ((await (await route(request)).json()) as { applied: number }).applied;
}

/** A webhook carrying one change. */
const hook = (field: string, value: Record<string, unknown>) => ({ entry: [{ changes: [{ field, value }] }] });

/** WhatsApp's time for AT, in seconds. */
const AT = new Date("2026-11-02T10:00:00Z");
const SECONDS = String(AT.getTime() / 1000);

/** A status WhatsApp reports of message `id`. */
const status = (id: string, kind: string, more: Record<string, unknown> = {}) =>
  hook("messages", { statuses: [{ id, status: kind, timestamp: SECONDS, recipient_id: "447700900123", ...more }] });

/** A message to us from `from`. */
const message = (fields: Record<string, unknown>, from = "447700900123") =>
  hook("messages", { messages: [{ id: "wamid.in-1", from, timestamp: SECONDS, type: "text", ...fields }] });

let sent: Notification[];
beforeEach(() => {
  vi.stubEnv("WHATSAPP_TOKEN", "token");
  vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
});
afterEach(() => vi.unstubAllEnvs());

/**
 * A copy of a text, sent to Jane's number as WhatsApp's message `wamid`,
 * its text in `state`; its ID.
 */
async function sentCopy(wamid = "wamid.out-1", state = "sending"): Promise<number> {
  const [known] = await query<{ id: number }>(
    "SELECT supporter_id::int AS id FROM supporter_links WHERE luma_user_id = 'usr-jane'",
  );
  const jane =
    known?.id ?? (await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" }));
  const text = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
  await query("UPDATE mailings SET title = 'March day', template_id = $2, due_at = now(), state = $3 WHERE id = $1", [
    text,
    await addTemplate("March day"),
    state,
  ]);
  const { id } = await addRow("broadcast_messages", {
    mailing_id: text,
    supporter_id: jane,
    address: "+447700900123",
    sent_at: sql("now()"),
  });
  await addTextSend(wamid, { broadcast_message_id: id });
  return id;
}

/** A text of ours sent to Jane's number as WhatsApp's message `wamid`, with the message it sent. */
async function addTextSend(wamid: string, of: Row<"sends"> = {}): Promise<void> {
  await addRow("sends", {
    purpose: "broadcast",
    provider: "whatsapp",
    went_as: "whatsapp",
    address: "+447700900123",
    message_id: wamid,
    ...of,
  });
}

/** Our answer to a reply, sent to Jane's number as WhatsApp's message `wamid`; its ID. */
async function addAnswer(wamid: string, row: Row<"broadcast_answers">): Promise<number> {
  const { id } = await addRow("broadcast_answers", row);
  await addTextSend(wamid, { purpose: "broadcast-answer", broadcast_answer_id: id });
  return id;
}

/** A copy as kept: its status, why it was skipped, and its history's kinds. */
const copyOf = async (id: number) => {
  const [copy] = await query<{ status: string; skip: string | null; held: boolean }>(
    `SELECT status, skip_reason AS skip, not_before IS NOT NULL AS held FROM broadcast_messages WHERE id = $1`,
    [id],
  );
  const events = await query<{ kind: string; details: Record<string, unknown> }>(
    `SELECT kind, details FROM ${copyHistory("$1::bigint")} h WHERE kind <> 'sent' ORDER BY tier, ord`,
    [id],
  );
  return { ...copy, events };
};

/** WhatsApp taking each text we send, or refusing it; what each send asked for. */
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

/** The number's open opt-outs, by how they were given. */
const stops = async () =>
  (
    await query<{ ref: string }>(
      "SELECT source_ref AS ref FROM opt_outs WHERE address = '+447700900123' AND resubscribed_at IS NULL ORDER BY id",
    )
  ).map((row) => row.ref.split(" ")[0]);

describeWithDatabase("WhatsApp's webhook", () => {
  useTestDatabase();
  // After the database is emptied, so it keeps the admin notifications() adds.
  beforeEach(async () => {
    sent = await notifications();
  });

  it("keeps a text delivered and read, each once, and nothing of one it doesn't know", async () => {
    const id = await sentCopy();
    expect(await recordWhatsAppWebhook(status("wamid.out-1", "sent"))).toBe(0);
    expect(await recordWhatsAppWebhook(status("wamid.out-1", "read"))).toBe(1);
    expect(await recordWhatsAppWebhook(status("wamid.out-1", "delivered"))).toBe(1);
    expect(await recordWhatsAppWebhook(status("wamid.out-1", "read"))).toBe(1);
    expect(await copyOf(id)).toEqual({
      status: "delivered",
      skip: null,
      held: false,
      events: [
        { kind: "delivered", details: {} },
        { kind: "read", details: {} },
      ],
    });
    expect(await recordWhatsAppWebhook(status("wamid.nobody", "read"))).toBe(0);
  });

  it("skips from then on a number that isn't on WhatsApp", async () => {
    const id = await sentCopy();
    const failed = status("wamid.out-1", "failed", { errors: [{ code: 131026, title: "Message undeliverable" }] });
    expect(await recordWhatsAppWebhook(failed)).toBe(1);
    expect(await copyOf(id)).toEqual({
      status: "skipped",
      skip: "unreachable",
      held: false,
      events: [{ kind: "failed", details: { code: 131026, title: "Message undeliverable" } }],
    });
    expect(await query("SELECT number, message_id::int AS copy FROM unreachable_numbers")).toEqual([
      { number: "+447700900123", copy: id },
    ]);
  });

  it("stops every text to someone who stopped marketing messages", async () => {
    const id = await sentCopy();
    expect(
      await recordWhatsAppWebhook(status("wamid.out-1", "failed", { errors: [{ code: 131050, title: "Not sent" }] })),
    ).toBe(1);
    expect(await copyOf(id)).toMatchObject({
      status: "skipped",
      skip: "unsubscribed",
      events: [{ kind: "opted-out" }],
    });
    expect(await stops()).toEqual(["refused"]);
  });

  it("holds a day one WhatsApp held back while its text is sending, and fails it once the text has finished", async () => {
    const id = await sentCopy();
    expect(
      await recordWhatsAppWebhook(status("wamid.out-1", "failed", { errors: [{ code: 131049, title: "Not sent" }] })),
    ).toBe(1);
    expect(await copyOf(id)).toEqual({ status: "scheduled", skip: null, held: true, events: [] });
    const done = await sentCopy("wamid.out-2", "sent");
    expect(
      await recordWhatsAppWebhook(status("wamid.out-2", "failed", { errors: [{ code: 131049, title: "Not sent" }] })),
    ).toBe(1);
    expect(await copyOf(done)).toMatchObject({
      status: "failed",
      events: [{ kind: "failed", details: { code: 131049, title: "Not sent" } }],
    });
  });

  it("fails one that failed for any other reason, or none given, each failure in its history", async () => {
    const id = await sentCopy();
    expect(await recordWhatsAppWebhook(status("wamid.out-1", "failed"))).toBe(1);
    expect(
      await recordWhatsAppWebhook(status("wamid.out-1", "failed", { errors: [{ code: 131000, title: "Not sent" }] })),
    ).toBe(1);
    // One WhatsApp can't take for now, which a send would put back, has gone as far as it will: it's failed too.
    expect(
      await recordWhatsAppWebhook(status("wamid.out-1", "failed", { errors: [{ code: 130429, title: "Not sent" }] })),
    ).toBe(1);
    expect(await copyOf(id)).toMatchObject({
      status: "failed",
      events: [
        { kind: "failed", details: { code: null, title: null } },
        { kind: "failed", details: { code: 131000, title: "Not sent" } },
        { kind: "failed", details: { code: 130429, title: "Not sent" } },
      ],
    });
  });

  it("keeps a reply, once, under the text it quotes, or else the newest sent to the number", async () => {
    const quoted = await sentCopy("wamid.out-1");
    expect(
      await recordWhatsAppWebhook(message({ text: { body: "See you there!" }, context: { id: "wamid.out-1" } })),
    ).toBe(1);
    expect(
      await recordWhatsAppWebhook(message({ text: { body: "See you there!" }, context: { id: "wamid.out-1" } })),
    ).toBe(0);
    expect(
      await query(
        "SELECT message_id::int AS copy, from_address AS from, body, received_at AS at FROM broadcast_replies",
      ),
    ).toEqual([{ copy: quoted, from: "+447700900123", body: "See you there!", at: AT }]);
    expect((await copyOf(quoted)).events).toEqual([{ kind: "replied", details: {} }]);
    await query("UPDATE broadcast_messages SET sent_at = now() - interval '1 day' WHERE id = $1", [quoted]);
    const newest = await sentCopy("wamid.out-2");
    // One that's more than words is kept as its kind, with the words it came with.
    expect(
      await recordWhatsAppWebhook(message({ id: "wamid.in-2", type: "image", image: { caption: "Our banner" } })),
    ).toBe(1);
    expect(await query("SELECT kind, body FROM broadcast_replies WHERE message_id = $1", [newest])).toEqual([
      { kind: "image", body: "Our banner" },
    ]);
    // One with no words at all, a voice note, is kept as its kind alone.
    expect(await recordWhatsAppWebhook(message({ id: "wamid.in-3", type: "audio", audio: { voice: true } }))).toBe(1);
    expect(await query("SELECT kind, body FROM broadcast_replies WHERE provider_message_id = 'wamid.in-3'")).toEqual([
      { kind: "voice", body: null },
    ]);
  });

  /** The reactions kept, oldest first. */
  const reactions = () =>
    query(
      `SELECT message_id::int AS copy, body, reaction_to AS to, removed_at AS removed, outcome
       FROM broadcast_replies WHERE kind = 'reaction' ORDER BY id`,
    );
  /** A reaction to our message `to`, with `emoji`, or none for one taken back. */
  const reaction = (id: string, to: string, emoji?: string, seconds = SECONDS) =>
    message({ id, type: "reaction", timestamp: seconds, reaction: { message_id: to, ...(emoji && { emoji }) } });

  it("keeps a reaction, once, as a reply to the text it's to, not the newest, its emoji its words", async () => {
    const reacted = await sentCopy("wamid.out-1");
    await sentCopy("wamid.out-2");
    expect(await recordWhatsAppWebhook(reaction("wamid.in-1", "wamid.out-1", "👍"))).toBe(1);
    expect(await recordWhatsAppWebhook(reaction("wamid.in-1", "wamid.out-1", "👍"))).toBe(0);
    expect(await reactions()).toEqual([{ copy: reacted, body: "👍", to: "wamid.out-1", removed: null, outcome: null }]);
    // A reply as any other: in the copy's history, and waiting for staff.
    expect((await copyOf(reacted)).events).toEqual([{ kind: "replied", details: {} }]);
  });

  it("marks a reaction removed when they take it back, or put another in its place, which is kept too", async () => {
    const copy = await sentCopy("wamid.out-1");
    const later = (minutes: number) => String(Number(SECONDS) + minutes * 60);
    const at = (minutes: number) => new Date(AT.getTime() + minutes * 60 * 1000);
    await recordWhatsAppWebhook(reaction("wamid.in-1", "wamid.out-1", "👍"));
    // Another in its place: the first is removed from then.
    expect(await recordWhatsAppWebhook(reaction("wamid.in-2", "wamid.out-1", "❤️", later(1)))).toBe(1);
    expect(await reactions()).toMatchObject([
      { copy, body: "👍", removed: at(1) },
      { copy, body: "❤️", removed: null },
    ]);
    // Taken back, which has no emoji: marked removed, once, and nothing new kept.
    expect(await recordWhatsAppWebhook(reaction("wamid.in-3", "wamid.out-1", undefined, later(2)))).toBe(1);
    expect(await recordWhatsAppWebhook(reaction("wamid.in-3", "wamid.out-1", undefined, later(2)))).toBe(0);
    expect(await reactions()).toMatchObject([
      { body: "👍", removed: at(1) },
      { body: "❤️", removed: at(2) },
    ]);
    // One taken back that was never kept, or that names no message, changes nothing.
    expect(await recordWhatsAppWebhook(reaction("wamid.in-4", "wamid.unknown"))).toBe(0);
    expect(await recordWhatsAppWebhook(message({ id: "wamid.in-5", type: "reaction" }))).toBe(0);
    expect(await reactions()).toHaveLength(2);
  });

  it("keeps a reaction to our answer under the text the answer's reply was to, and one to no message of ours under the newest", async () => {
    const copy = await sentCopy();
    const { id: reply } = await addRow("broadcast_replies", {
      message_id: copy,
      received_at: sql("now()"),
      from_address: "+447700900123",
      subject: "",
      provider_message_id: "wamid.in-0",
      body: "When is it?",
    });
    await addAnswer("wamid.answer", {
      reply_id: reply,
      draft_id: sql("gen_random_uuid()"),
      body: {},
      sent_at: sql("now()"),
    });
    await query("UPDATE broadcast_messages SET sent_at = now() - interval '1 day' WHERE id = $1", [copy]);
    const newest = await sentCopy("wamid.out-2");
    await recordWhatsAppWebhook(reaction("wamid.in-1", "wamid.answer", "🙏"));
    await recordWhatsAppWebhook(reaction("wamid.in-2", "wamid.gone", "👀"));
    expect(await reactions()).toMatchObject([
      { copy, body: "🙏", to: "wamid.answer" },
      { copy: newest, body: "👀", to: "wamid.gone" },
    ]);
  });

  it("keeps a reply to our answer under the text the answer's reply was to", async () => {
    const copy = await sentCopy();
    const { id: reply } = await addRow("broadcast_replies", {
      message_id: copy,
      received_at: sql("now()"),
      from_address: "+447700900123",
      subject: "",
      provider_message_id: "wamid.in-0",
      body: "When is it?",
    });
    await addAnswer("wamid.answer", {
      reply_id: reply,
      draft_id: sql("gen_random_uuid()"),
      body: {},
      sent_at: sql("now()"),
    });
    // A newer text to them, which a reply quoting our answer isn't to.
    await sentCopy("wamid.out-2");
    expect(await recordWhatsAppWebhook(message({ text: { body: "Thanks!" }, context: { id: "wamid.answer" } }))).toBe(
      1,
    );
    expect(await query("SELECT message_id::int AS copy FROM broadcast_replies WHERE body = 'Thanks!'")).toEqual([
      { copy },
    ]);
  });

  it("keeps our reply delivered, read and failed, each once, in its own history and not the copy's", async () => {
    const copy = await sentCopy();
    const { id: reply } = await addRow("broadcast_replies", {
      message_id: copy,
      received_at: sql("now()"),
      from_address: "+447700900123",
      subject: "",
      provider_message_id: "wamid.in-0",
      body: "When is it?",
    });
    const answer = await addAnswer("wamid.answer", {
      reply_id: reply,
      draft_id: sql("gen_random_uuid()"),
      body: {},
      sent_at: sql("now()"),
    });
    const ours = () =>
      query(
        "SELECT e.kind, e.details FROM send_events e JOIN sends s ON s.id = e.send_id WHERE s.broadcast_answer_id = $1 ORDER BY e.id",
        [answer],
      );
    expect(await recordWhatsAppWebhook(status("wamid.answer", "sent"))).toBe(0);
    // Read before delivered, as webhooks can come out of order: read is delivered too.
    expect(await recordWhatsAppWebhook(status("wamid.answer", "read"))).toBe(1);
    expect(await recordWhatsAppWebhook(status("wamid.answer", "delivered"))).toBe(1);
    expect(await recordWhatsAppWebhook(status("wamid.answer", "read"))).toBe(1);
    const failed = status("wamid.answer", "failed", { errors: [{ code: 131047, title: "Re-engagement message" }] });
    expect(await recordWhatsAppWebhook(failed)).toBe(1);
    expect(await recordWhatsAppWebhook(failed)).toBe(1);
    expect(await recordWhatsAppWebhook(status("wamid.answer", "failed"))).toBe(1);
    expect(await ours()).toEqual([
      { kind: "delivered", details: {} },
      { kind: "read", details: {} },
      { kind: "failed", details: { code: 131047, title: "Re-engagement message" } },
    ]);
    expect(await copyOf(copy)).toMatchObject({ status: "sent", events: [] });
  });

  it("puts a reply back for staff when our newest reply to it fails, but not an opt-out, nor for an older reply", async () => {
    const copy = await sentCopy();
    /** Their reply, dealt with as `outcome`, and our replies to it, sent `ago` each; theirs, and ours' IDs. */
    const replied = async (wamid: string, outcome: string, ago: string[]) => {
      const { id: reply } = await addRow("broadcast_replies", {
        message_id: copy,
        received_at: sql("now()"),
        from_address: "+447700900123",
        subject: "",
        provider_message_id: wamid,
        body: "When is it?",
        outcome,
        dealt_by: "jo@pauseai.uk",
        dealt_at: sql("now()"),
      });
      for (const [i, interval] of ago.entries()) {
        await addAnswer(`${wamid}.ours-${i}`, {
          reply_id: reply,
          draft_id: sql("gen_random_uuid()"),
          body: {},
          sent_at: sql(`now() - interval '${interval}'`),
        });
      }
      return reply;
    };
    const outcome = async (reply: number) =>
      (await query("SELECT outcome, dealt_by, dealt_at FROM broadcast_replies WHERE id = $1", [reply]))[0];
    const answered = await replied("wamid.in-1", "answered", ["1 hour", "5 minutes"]);
    // The older of our two replies failing: the newer went, so the reply stays answered.
    expect(await recordWhatsAppWebhook(status("wamid.in-1.ours-0", "failed"))).toBe(1);
    expect(await outcome(answered)).toMatchObject({ outcome: "answered" });
    expect(await recordWhatsAppWebhook(status("wamid.in-1.ours-1", "failed"))).toBe(1);
    expect(await outcome(answered)).toEqual({ outcome: null, dealt_by: null, dealt_at: null });
    const stop = await replied("wamid.in-2", "opted-out", ["1 minute"]);
    expect(await recordWhatsAppWebhook(status("wamid.in-2.ours-0", "failed"))).toBe(1);
    expect(await outcome(stop)).toMatchObject({ outcome: "opted-out" });
  });

  it("keeps what became of a waiting-room message on its send, its link not sent if it fails, and of a text with no message kept", async () => {
    const { id: person } = await addRow("waiting_room", {
      number: "+447700900123",
      profile_name: "Jane",
      asked_at: sql("now()"),
      state: "let-in",
      decided_at: sql("now()"),
    });
    const { id: link } = await addRow("waiting_room_messages", {
      person_id: person,
      ours: true,
      body: "The link",
      at: "2026-12-01T10:00:00Z",
    });
    await query("UPDATE waiting_room SET link_sent_at = '2026-12-01T10:00:00Z' WHERE id = $1", [person]);
    await addTextSend("wamid.link", { purpose: "waiting-room", waiting_room_message_id: link });
    await addTextSend("wamid.stop-answer", { purpose: "broadcast-answer" });
    expect(await recordWhatsAppWebhook(status("wamid.link", "delivered"))).toBe(1);
    const failed = status("wamid.link", "failed", { errors: [{ code: 131026, title: "Message undeliverable" }] });
    expect(await recordWhatsAppWebhook(failed)).toBe(1);
    expect(await recordWhatsAppWebhook(status("wamid.stop-answer", "failed"))).toBe(1);
    expect(
      await query(
        "SELECT s.message_id AS id, e.kind, e.details FROM send_events e JOIN sends s ON s.id = e.send_id ORDER BY e.id",
      ),
    ).toEqual([
      { id: "wamid.link", kind: "delivered", details: {} },
      { id: "wamid.link", kind: "failed", details: { code: 131026, title: "Message undeliverable" } },
      { id: "wamid.stop-answer", kind: "failed", details: { code: null, title: null } },
    ]);
    expect(await query("SELECT link_sent_at FROM waiting_room")).toEqual([{ link_sent_at: null }]);
  });

  it("keeps a failure of our reply with no why given", async () => {
    const copy = await sentCopy();
    const { id: reply } = await addRow("broadcast_replies", {
      message_id: copy,
      received_at: sql("now()"),
      from_address: "+447700900123",
      subject: "",
      provider_message_id: "wamid.in-0",
      body: "When is it?",
    });
    await addAnswer("wamid.answer", {
      reply_id: reply,
      draft_id: sql("gen_random_uuid()"),
      body: {},
      sent_at: sql("now()"),
    });
    expect(await recordWhatsAppWebhook(status("wamid.answer", "failed"))).toBe(1);
    expect(
      await query(
        "SELECT e.kind, e.details FROM send_events e JOIN sends s ON s.id = e.send_id WHERE s.broadcast_answer_id IS NOT NULL",
      ),
    ).toEqual([{ kind: "failed", details: { code: null, title: null } }]);
  });

  it("takes a reply saying stop, whatever its case, as a stop of the copy it answers, kept as an opt-out", async () => {
    const id = await sentCopy();
    expect(await recordWhatsAppWebhook(message({ text: { body: " STOP " }, context: { id: "wamid.out-1" } }))).toBe(1);
    expect(await stops()).toEqual(["reply"]);
    expect((await copyOf(id)).events).toEqual([{ kind: "opted-out", details: {} }]);
    expect(
      await query("SELECT message_id::int AS copy, body, outcome, dealt_by AS by, automatic FROM broadcast_replies"),
    ).toEqual([{ copy: id, body: " STOP ", outcome: "opted-out", by: SITE_ACTOR, automatic: false }]);
  });

  it("answers a stop once, saying what it stopped, with a link to the page for the number", async () => {
    const sends = whatsAppTakes();
    const id = await sentCopy();
    await query("UPDATE broadcast_messages SET topics = '{events}' WHERE id = $1", [id]);
    await recordWhatsAppWebhook(message({ text: { body: "stop" }, context: { id: "wamid.out-1" } }));
    await recordWhatsAppWebhook(message({ id: "wamid.in-2", text: { body: "stop" }, context: { id: "wamid.out-1" } }));
    expect(sends).toEqual([
      expect.objectContaining({
        to: "447700900123",
        type: "text",
        text: expect.objectContaining({ body: expect.any(String) }),
      }),
    ]);
    const body = (sends[0] as { text: { body: string } }).text.body;
    const link = body.match(/https:\/\/pauseai\.uk\/contact-preferences\/\S+/)![0];
    expect(body).toBe(stopAnswer("PauseAI UK", ["events"], link));
    const page = await linkPage(link.split("/").at(-1)!);
    expect(page).toMatchObject({ number: true, view: { address: "+447700900123", numbers: ["+447700900123"] } });
    // The answer, kept under the stop's reply, so the copy's thread shows it.
    expect(
      await query(`SELECT a.sent_by AS by, a.status, s.message_id AS id, a.body #>> '{content,0,content,0,text}' AS words
                   FROM broadcast_answers a JOIN broadcast_replies r ON r.id = a.reply_id
                     JOIN sends s ON s.broadcast_answer_id = a.id`),
    ).toEqual([{ by: SITE_ACTOR, status: "sent", id: "wamid.answer", words: body }]);
  });

  it("answers a stop from a number we never texted, keeping no reply, as there's no thread for it", async () => {
    const sends = whatsAppTakes();
    await recordWhatsAppWebhook(message({ text: { body: "stop" } }, "447700900999"));
    expect(sends).toEqual([expect.objectContaining({ to: "447700900999", type: "text" })]);
    expect(await query("SELECT 1 FROM broadcast_replies")).toEqual([]);
    expect(await query("SELECT 1 FROM broadcast_answers")).toEqual([]);
    // Its send is in the log, with no message of ours kept.
    expect(
      await query("SELECT purpose, address, message_id, broadcast_answer_id FROM sends WHERE provider = 'whatsapp'"),
    ).toEqual([
      { purpose: "broadcast-answer", address: "+447700900999", message_id: "wamid.answer", broadcast_answer_id: null },
    ]);
  });

  it("reports a stop's answer to a number we never texted once, by its send, where its send broke off", async () => {
    whatsAppTakes();
    server.use(http.post(/graph\.facebook\.com\/.*\/messages$/, () => HttpResponse.error()));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await recordWhatsAppWebhook(message({ text: { body: "stop" } }, "447700900999"));
    expect(error).toHaveBeenCalledWith(
      broadcastProblems.textNotSent({ purpose: "broadcast-answer" }).what,
      expect.anything(),
    );
    expect(error).not.toHaveBeenCalledWith(broadcastProblems.stopNotAnswered().what);
    expect(await query("SELECT outcome FROM sends WHERE provider = 'whatsapp'")).toEqual([{ outcome: "failed" }]);
  });

  it("keeps a stop whose answer doesn't go, reporting it, and answers none without WhatsApp's keys", async () => {
    whatsAppTakes(true);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await sentCopy();
    await recordWhatsAppWebhook(message({ text: { body: "stop" }, context: { id: "wamid.out-1" } }));
    expect(await stops()).toEqual(["reply"]);
    expect(error).toHaveBeenCalledWith(broadcastProblems.stopNotAnswered().what);
    expect(await query("SELECT 1 FROM broadcast_answers")).toEqual([]);
    error.mockClear();
    vi.unstubAllEnvs();
    await recordWhatsAppWebhook(message({ id: "wamid.in-2", text: { body: "stop" } }, "447700900124"));
    expect(error).not.toHaveBeenCalled();
  });

  it("keeps a stop whose answer breaks, reporting why", async () => {
    whatsAppTakes();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await sentCopy();
    vi.mocked(newNumberLink).mockRejectedValueOnce(new Error("No link"));
    await recordWhatsAppWebhook(message({ text: { body: "stop" }, context: { id: "wamid.out-1" } }));
    expect(await stops()).toEqual(["reply"]);
    expect(error).toHaveBeenCalledWith(broadcastProblems.stopNotAnswered().what, expect.anything());
  });

  it("keeps any other button pressed, or words that aren't a stop, as a reply", async () => {
    await sentCopy();
    expect(await recordWhatsAppWebhook(message({ type: "button", button: { text: "Count me in" } }))).toBe(1);
    expect(await recordWhatsAppWebhook(message({ id: "wamid.in-2", text: { body: "Please stop by the stall" } }))).toBe(
      1,
    );
    expect(await stops()).toEqual([]);
    expect(await query("SELECT body FROM broadcast_replies ORDER BY id")).toEqual([
      { body: "Count me in" },
      { body: "Please stop by the stall" },
    ]);
  });

  it("keeps a message that answers no text of ours as a stray chat in the waiting room, with its sender's name", async () => {
    const stray = message({ text: { body: "Hello, is this PauseAI?" } }, "447700900999");
    stray.entry[0].changes[0].value.contacts = [{ wa_id: "447700900999", profile: { name: "Kim" } }];
    expect(await recordWhatsAppWebhook(stray)).toBe(1);
    // WhatsApp sending it again keeps it once.
    await recordWhatsAppWebhook(stray);
    expect(
      await query(
        `SELECT w.state, w.profile_name AS name, w.asked_at AS "askedAt", m.body FROM waiting_room w
         JOIN waiting_room_messages m ON m.person_id = w.id WHERE w.number = '+447700900999'`,
      ),
    ).toEqual([{ state: "stray", name: "Kim", askedAt: null, body: "Hello, is this PauseAI?" }]);
    expect(sent.map((email) => email.Subject)).not.toContain(expect.stringContaining("+447700900999"));
  });

  it("starts the waiting room for a message asking to join, with the name WhatsApp gives its sender, and doesn't email staff", async () => {
    whatsAppTakes();
    const join = message({ text: { body: "Hi PauseAI UK, I'd like to join (parents)" } }, "447700900999");
    join.entry[0].changes[0].value.contacts = [{ wa_id: "447700900999", profile: { name: "Sam" } }];
    expect(await recordWhatsAppWebhook(join)).toBe(1);
    const [person] = await query<{ name: string; from: string }>(
      `SELECT profile_name AS name, came_from AS from FROM waiting_room WHERE number = '+447700900999'`,
    );
    expect(person).toEqual({ name: "Sam", from: "parents" });
    expect(sent).toEqual([]);
  });

  it('keeps "join" from someone we text as a reply to their text, and only the button\'s message starts the waiting room', async () => {
    whatsAppTakes();
    const copy = await sentCopy("wamid.out-1", "sent");
    expect(await recordWhatsAppWebhook(message({ text: { body: "Can I join the march on Saturday?" } }))).toBe(1);
    const replies = await query<{ body: string }>("SELECT body FROM broadcast_replies WHERE message_id = $1", [copy]);
    expect(replies).toEqual([{ body: "Can I join the march on Saturday?" }]);
    expect(
      await recordWhatsAppWebhook(
        message({ id: "wamid.in-2", text: { body: "Hi PauseAI UK, I'd like to join (parents)" } }),
      ),
    ).toBe(1);
    const [person] = await query<{ from: string }>(
      "SELECT came_from AS from FROM waiting_room WHERE number = '+447700900123'",
    );
    expect(person).toEqual({ from: "parents" });
  });

  it("keeps one that's more than words in the same stray chat, as what it was with its words", async () => {
    await recordWhatsAppWebhook(message({ type: "image", image: { caption: "Our banner" } }, "447700900999"));
    await recordWhatsAppWebhook(
      message(
        { id: "wamid.in-2", type: "reaction", reaction: { message_id: "wamid.gone", emoji: "👍" } },
        "447700900999",
      ),
    );
    expect(
      await query(
        `SELECT m.kind, m.body FROM waiting_room w JOIN waiting_room_messages m ON m.person_id = w.id
         WHERE w.number = '+447700900999' ORDER BY m.id`,
      ),
    ).toEqual([
      { kind: "image", body: "Our banner" },
      { kind: "reaction", body: "👍" },
    ]);
  });

  it("takes WhatsApp's setting for marketing messages: off a stop, back on lifting only that stop", async () => {
    const preference = (value: string, more: Record<string, unknown> = {}) =>
      hook("user_preferences", {
        user_preferences: [
          { wa_id: "447700900123", category: "marketing_messages", value, timestamp: SECONDS, ...more },
        ],
      });
    expect(await recordWhatsAppWebhook(preference("stop"))).toBe(1);
    expect(await stops()).toEqual(["setting"]);
    expect(await recordWhatsAppWebhook(preference("resume"))).toBe(1);
    expect(await stops()).toEqual([]);
    expect(await recordWhatsAppWebhook(preference("something"))).toBe(0);
    expect(await recordWhatsAppWebhook(preference("stop", { category: "other" }))).toBe(0);
  });

  it("applies what WhatsApp decided of a template, and the category it gave it", async () => {
    const id = await addTemplate("March day", { status: "pending" });
    await query("UPDATE whatsapp_template_variants SET meta_name = 'march_day_1' WHERE id = $1", [
      (await variantsOf(id)).first,
    ]);
    const decided = (event: string, reason: unknown) =>
      hook("message_template_status_update", { event, message_template_name: "march_day_1", reason });
    expect(await recordWhatsAppWebhook(decided("REJECTED", "INVALID_FORMAT"))).toBe(1);
    expect(await query("SELECT rejected_reason AS reason FROM whatsapp_template_variants")).toEqual([
      { reason: "INVALID_FORMAT" },
    ]);
    await query("UPDATE whatsapp_template_variants SET status = 'pending', rejected_at = NULL, rejected_reason = NULL");
    expect(await recordWhatsAppWebhook(decided("REJECTED", undefined))).toBe(1);
    expect(await query("SELECT rejected_reason AS reason FROM whatsapp_template_variants")).toEqual([
      { reason: "NONE" },
    ]);
    const category = hook("template_category_update", {
      message_template_name: "march_day_1",
      new_category: "UTILITY",
      previous_category: "MARKETING",
    });
    expect(await recordWhatsAppWebhook(category)).toBe(0);
    expect(await query("SELECT category FROM whatsapp_template_variants")).toEqual([{ category: "UTILITY" }]);
  });

  it("applies a template's new quality score, as WhatsApp sends it", async () => {
    const quality = (score: string) =>
      hook("message_template_quality_update", {
        previous_quality_score: "GREEN",
        new_quality_score: score,
        message_template_id: 806312974732579,
        message_template_name: "march_day_1",
        message_template_language: "en_GB",
      });
    expect(await recordWhatsAppWebhook(quality("YELLOW"))).toBe(0);
    const id = await addTemplate("March day", { status: "approved" });
    await query("UPDATE whatsapp_template_variants SET meta_name = 'march_day_1' WHERE id = $1", [
      (await variantsOf(id)).first,
    ]);
    expect(await recordWhatsAppWebhook(quality("YELLOW"))).toBe(1);
    expect(await recordWhatsAppWebhook(quality("UNKNOWN"))).toBe(0);
  });

  it("emails staff what WhatsApp says of our number or our account, linking to it in WhatsApp Manager", async () => {
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "1234");
    const value = { display_phone_number: "447700900000", event: "DOWNGRADE", current_limit: "TIER_250" };
    expect(await recordWhatsAppWebhook(hook("phone_number_quality_update", value))).toBe(1);
    expect(sent).toEqual([
      expect.objectContaining({
        Subject: broadcastsCopy.notifications.whatsAppAlert.title("phone_number_quality_update"),
        TextBody: expect.stringContaining('"event": "DOWNGRADE"'),
      }),
    ]);
    expect(sent[0]!.TextBody).toContain("https://business.facebook.com/wa/manage/home/?waba_id=1234");
    vi.unstubAllEnvs();
  });

  it("reads each change as an event of its field's type, whatever entry it's in, and fails on a body of another shape", () => {
    const body = {
      entry: [
        { changes: [{ field: "messages", value: { statuses: [] } }] },
        { changes: [{ field: "security", value: { event: "PIN" } }] },
      ],
    };
    expect(whatsAppChanges(body)).toEqual([
      { type: "messages", event: { statuses: [] } },
      { type: "security", event: { event: "PIN" } },
    ]);
    for (const odd of [{}, { entry: 5 }, { entry: [{}] }, { entry: [{ changes: [{ field: "messages" }] }] }]) {
      expect(() => whatsAppChanges(odd), JSON.stringify(odd)).toThrow("WhatsApp's JSON for a webhook isn't the shape");
    }
  });

  it("changes nothing for a field it doesn't read, or messages with nothing in them", async () => {
    expect(await recordWhatsAppWebhook(hook("security", { event: "PIN_CHANGED" }))).toBe(0);
    expect(await recordWhatsAppWebhook(hook("messages", {}))).toBe(0);
    expect(sent).toEqual([]);
  });

  it("throws for a change without what it reads, such as a message from someone whose number Meta leaves out, so it's sent again", async () => {
    await expect(recordWhatsAppWebhook(message({ from: undefined, from_user_id: "GB.1" }))).rejects.toThrow(
      "messages.0.from: ",
    );
    await expect(recordWhatsAppWebhook(hook("user_preferences", {}))).rejects.toThrow("user_preferences: ");
  });
});
