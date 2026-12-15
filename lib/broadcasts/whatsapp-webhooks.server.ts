import "server-only";
import { countBroadcastReplies } from "./reply-notifications.server";
import { randomUUID } from "node:crypto";
import { SITE_ACTOR } from "./broadcasts";
import type { LetterDoc } from "@/lib/letters/format";
import type { Topic } from "@/lib/supporters/contact-permissions";
import { siteUrl } from "@/lib/site-url.server";
import { stopAnswer } from "./whatsapp-template";
import { textBackend } from "./channels.server";
import { holdCopy } from "./sending.server";
import { query, transaction } from "@/lib/server/db.server";
import { newNumberLink } from "@/lib/supporters/email-settings.server";
import { notifyAfresh } from "@/lib/email/notify.server";
import { whatsAppAlert } from "./broadcast-notifications.server";
import { config } from "@/lib/server/config.server";
import { sendText, signedByMeta } from "@/lib/server/outside-services/whatsapp.server";
import { problem } from "@/lib/server/problems.server";
import type { WebhookEvent } from "@/lib/server/webhook-route.server";
import { numberOf, recordWhatsAppResume, recordWhatsAppStop, stoppedTopics } from "./whatsapp-stops.server";
import { WHATSAPP_ERRORS } from "./whatsapp-texts.server";
import { markUnreachable } from "./unreachable.server";
import { applyTemplateQuality, applyTemplateStatus } from "./whatsapp-templates.server";
import { messageWords, type WhatsAppMessage } from "./whatsapp-messages";
import { broadcastProblems } from "./copy";
import { keepStray, receiveWaitingRoomMessage } from "./waiting-room.server";

// What WhatsApp's webhook tells us (app/api/whatsapp/route.ts), each change
// by its field: what became of each text sent (delivered, read, failed),
// messages people send us, a stop or resume in WhatsApp's own setting, what
// it decided of a template, and anything about our number or account staff
// should know. Meta may send a webhook twice, so each is applied once, but
// for a copy's failure and an alert to staff.
// https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference

/** Whether Meta signed a webhook's request, over its body as it came, with our app's secret. Without one set, none is. */
export function isMeta(request: Request, body: string): boolean {
  const secret = config.whatsappAppSecret;
  return !!secret && signedByMeta(secret, body, request.headers.get("x-hub-signature-256"));
}

/** What one change a webhook carries says changed (its `value`), in the shape its field has. */
type Change = Record<string, unknown>;

/** What a webhook's body is, as far as we read it. */
export type WhatsAppWebhook = { entry?: { changes?: { field?: string; value?: Change }[] }[] };

/** The changes a webhook's body carries that say anything, each an event of its field's type. */
export function whatsAppChanges(body: object): WebhookEvent<Change>[] {
  const { entry = [] } = body as WhatsAppWebhook;
  return entry
    .flatMap(({ changes = [] }) => changes)
    .flatMap(({ field, value }) => (value ? [{ type: field, event: value }] : []));
}

type Status = {
  id: string;
  status: string;
  timestamp: string;
  recipient_id: string;
  errors?: { code?: number; title?: string }[];
};

type Message = WhatsAppMessage;

type Preference = { wa_id: string; category?: string; value?: string; timestamp?: string | number };

/** Who a message is from, as WhatsApp names them: their number, and their profile's name. */
type Contact = { wa_id?: string; profile?: { name?: string } };

/** A time WhatsApp gives, in seconds since 1970. */
const timeOf = (seconds: string | number | undefined): Date => new Date(Number(seconds ?? 0) * 1000);

/** The words a person sends to stop, as a text's footer says: compared in lower case, trimmed. */
const STOP_WORDS = ["stop", "unsubscribe"];

/** A copy of a broadcast by WhatsApp's ID for it, with its number. */
async function copyByMessage(messageId: string): Promise<{ id: number; status: string; sending: boolean } | undefined> {
  const [copy] = await query<{ id: number; status: string; sending: boolean }>(
    `SELECT c.id::int AS id, c.status, m.state = 'sending' AS sending
     FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id WHERE c.provider_message_id = $1`,
    [messageId],
  );
  return copy;
}

/** Our reply to a reply to a text (broadcast_answers), by WhatsApp's ID for it. */
async function answerByMessage(messageId: string): Promise<number | undefined> {
  const [answer] = await query<{ id: number }>(
    "SELECT id::int AS id FROM broadcast_answers WHERE provider_message_id = $1",
    [messageId],
  );
  return answer?.id;
}

/** Whose history an event is in: a copy's, or one of our replies'. */
type Owner = { copy: number } | { answer: number };

/** Adds an event to a copy's or our reply's history, once of each kind but a copy's failure. */
async function addEvent(owner: Owner, kind: string, at: Date, details: object = {}): Promise<void> {
  const column = "copy" in owner ? "message_id" : "answer_id";
  const id = "copy" in owner ? owner.copy : owner.answer;
  await query(
    `INSERT INTO broadcast_message_events (${column}, kind, at, details)
     SELECT $1, $2, $3, $4 WHERE NOT EXISTS (
       SELECT 1 FROM broadcast_message_events WHERE ${column} = $1 AND kind = $2
         AND (kind <> 'failed' OR answer_id IS NOT NULL))`,
    [id, kind, at, JSON.stringify(details)],
  );
}

/**
 * What became of our reply to a reply to a text: delivered, read, or failed,
 * with WhatsApp's why. A failure of our newest reply to it puts their reply
 * back for staff to deal with, as no one has, unless it was an opt-out.
 */
async function applyAnswerStatus(answerId: number, status: Status): Promise<boolean> {
  const at = timeOf(status.timestamp);
  if (status.status === "read") await addEvent({ answer: answerId }, "delivered", at);
  if (status.status === "delivered" || status.status === "read") {
    await addEvent({ answer: answerId }, status.status, at);
    return true;
  }
  if (status.status !== "failed") return false;
  const [error] = status.errors ?? [];
  await addEvent({ answer: answerId }, "failed", at, { code: error?.code ?? null, title: error?.title ?? null });
  await query(
    `UPDATE broadcast_replies r SET outcome = NULL, dealt_by = NULL, dealt_at = NULL
     FROM broadcast_answers a
     WHERE a.id = $1 AND r.id = a.reply_id AND r.outcome = 'answered' AND NOT EXISTS (
       SELECT 1 FROM broadcast_answers b WHERE b.reply_id = a.reply_id AND b.status = 'sent' AND b.sent_at > a.sent_at)`,
    [answerId],
  );
  return true;
}

/**
 * What became of a text: delivered or read, which a copy's history keeps;
 * or failed, as the number isn't on WhatsApp, which then skips it; as the
 * person stopped marketing messages, a stop; as they'd had enough lately,
 * held a day, while its broadcast is still sending; or anything else, a
 * failure. A text that's no copy may be our reply to a reply, whose history
 * keeps the same.
 */
async function applyStatus(status: Status): Promise<boolean> {
  const copy = await copyByMessage(status.id);
  if (!copy) {
    const answerId = await answerByMessage(status.id);
    return answerId !== undefined && applyAnswerStatus(answerId, status);
  }
  const at = timeOf(status.timestamp);
  if (status.status === "delivered" || status.status === "read") {
    await query("UPDATE broadcast_messages SET status = 'delivered' WHERE id = $1 AND status = 'sent'", [copy.id]);
    if (status.status === "read") await addEvent({ copy: copy.id }, "delivered", at);
    await addEvent({ copy: copy.id }, status.status, at);
    return true;
  }
  if (status.status !== "failed") return false;
  const [error] = status.errors ?? [];
  const number = numberOf(status.recipient_id);
  if (error?.code === WHATSAPP_ERRORS.unreachable) {
    await markUnreachable(number, copy.id);
    await query("UPDATE broadcast_messages SET status = 'skipped', skip_reason = 'not-on-whatsapp' WHERE id = $1", [
      copy.id,
    ]);
  } else if (error?.code === WHATSAPP_ERRORS.stopped) {
    await recordWhatsAppStop(number, "refused", status.id, at, copy.id);
    await query("UPDATE broadcast_messages SET status = 'skipped', skip_reason = 'unsubscribed' WHERE id = $1", [
      copy.id,
    ]);
    return true;
  } else if (error?.code === WHATSAPP_ERRORS.held && copy.sending) {
    await holdCopy(copy.id);
    return true;
  } else {
    await query("UPDATE broadcast_messages SET status = 'failed' WHERE id = $1", [copy.id]);
  }
  await addEvent({ copy: copy.id }, "failed", at, { code: error?.code ?? null, title: error?.title ?? null });
  return true;
}

/**
 * The copy a message from `number` answers: the one it quotes, or whose
 * answer it quotes; else the newest sent to the number.
 */
async function copyAnswered(number: string, quoted: string | undefined): Promise<number | undefined> {
  const [copy] = await query<{ id: number }>(
    `SELECT id FROM (
       SELECT id::int AS id, 0 AS rank, now() AS at FROM broadcast_messages WHERE provider_message_id = $2
       UNION ALL
       SELECT r.message_id::int, 1, now() FROM broadcast_answers a JOIN broadcast_replies r ON r.id = a.reply_id
       WHERE a.provider_message_id = $2
       UNION ALL
       SELECT id::int, 2, sent_at FROM broadcast_messages WHERE address = $1 AND sent_at IS NOT NULL
     ) c ORDER BY rank, at DESC LIMIT 1`,
    [number, quoted ?? ""],
  );
  return copy?.id;
}

/** Whether a message asks to stop: its words say so, whatever their case. */
function asksToStop(message: Message): boolean {
  const words = (message.text?.body ?? "").trim().toLowerCase();
  return message.type === "text" && STOP_WORDS.includes(words);
}

/**
 * Keeps a stop that answers copy `copyId` as a reply to it, recorded as an
 * opt-out by the site (SITE_ACTOR), so its thread shows it; its ID.
 */
async function keepStop(copyId: number, number: string, message: Message, at: Date): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, provider_message_id, body, automatic,
       outcome, dealt_by, dealt_at)
     VALUES ($1, $2, $3, '', $4, $5, false, 'opted-out', $6, $2) RETURNING id::int AS id`,
    [copyId, at, number, message.id, message.text!.body, SITE_ACTOR],
  );
  return id;
}

/**
 * Answers a stop, in the day WhatsApp takes words of our own after a
 * message: what it stopped, and a link to the contact preferences page for
 * the number; kept as the answer to the stop's reply, if it was kept as one.
 * A failure is reported, not thrown, as the stop is kept.
 */
async function answerStop(number: string, topics: Topic[], replyId?: number): Promise<void> {
  try {
    const backend = await textBackend();
    if (!backend) return;
    const link = siteUrl(await newNumberLink(number), undefined).toString();
    const words = stopAnswer(topics, link);
    const sent = await sendText(backend.keys, backend.number.id, number, words);
    if (!sent.sent) throw new Error(sent.reason);
    if (replyId) {
      const doc: LetterDoc = {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: words }] }],
      };
      await query(
        `INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status, sent_at, provider_message_id)
         VALUES ($1, $2, $3, $4, 'sent', now(), $5)`,
        [replyId, randomUUID(), SITE_ACTOR, JSON.stringify(doc), sent.id],
      );
    }
  } catch (error) {
    problem(broadcastProblems.stopNotAnswered(), error);
  }
}

/**
 * A reaction taken back: theirs to that message of ours, not yet removed,
 * is from then on. Says whether there was one.
 */
async function removeReaction(number: string, to: string | null, at: Date): Promise<boolean> {
  const removed = await query(
    `UPDATE broadcast_replies SET removed_at = $3
     WHERE kind = 'reaction' AND from_address = $1 AND reaction_to = $2 AND removed_at IS NULL RETURNING id`,
    [number, to, at],
  );
  return removed.length > 0;
}

/**
 * A message someone sent us: a stop, if it asks to, the first time kept as
 * a reply to the copy it answers, if any, and answered; else the waiting
 * room's, if it is (./waiting-room.server.ts), who it's from
 * named `profileName`; else a reply to the copy it answers, kept once, for staff, with its kind where it's more than
 * words; else, as it answers no text, a stray chat in the waiting room, for
 * staff to answer there (keepStray). A reaction answers
 * the message it's to, and is a reply as any other, its emoji its words:
 * one in place of another of theirs to the same message removes that one,
 * and one taken back, which has no emoji, is only marked removed.
 */
async function applyMessage(message: Message, profileName?: string): Promise<boolean> {
  const number = numberOf(message.from);
  const at = timeOf(message.timestamp);
  const reactionTo = message.type === "reaction" ? (message.reaction?.message_id ?? null) : null;
  const kept = messageWords(message);
  if (message.type === "reaction" && !kept.body) return removeReaction(number, reactionTo, at);
  const copyId = await copyAnswered(number, reactionTo ?? message.context?.id);
  if (asksToStop(message)) {
    const recorded = await recordWhatsAppStop(number, "reply", message.id, at, copyId);
    if (recorded) {
      const replyId = copyId ? await keepStop(copyId, number, message, at) : undefined;
      await answerStop(number, await stoppedTopics("reply", copyId), replyId);
    }
    return recorded;
  }
  const quoted = reactionTo ?? message.context?.id;
  if (await receiveWaitingRoomMessage({ number, messageId: message.id, at, kept, quoted, profileName })) return true;
  if (!copyId) return keepStray({ number, messageId: message.id, at, kept, profileName });
  return transaction(async (db) => {
    const added = await query(
      `INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, provider_message_id, body, automatic,
         kind, reaction_to)
       VALUES ($1, $2, $3, '', $4, $5, false, $6, $7) ON CONFLICT (org_id, provider_message_id) DO NOTHING RETURNING id::int AS id`,
      [copyId, at, number, message.id, kept.body, kept.kind, reactionTo],
      db,
    );
    if (added.length === 0) return false;
    if (reactionTo) {
      // Their reaction to a message is one emoji: this one is in place of any before it.
      await query(
        `UPDATE broadcast_replies SET removed_at = $4
         WHERE kind = 'reaction' AND from_address = $1 AND reaction_to = $2 AND removed_at IS NULL AND id <> $3`,
        [number, reactionTo, added[0].id, at],
        db,
      );
    }
    await query(
      "INSERT INTO broadcast_message_events (message_id, kind, at) VALUES ($1, 'replied', $2)",
      [copyId, at],
      db,
    );
    return true;
  });
}

/** A change to someone's WhatsApp setting for marketing messages: off is a stop of every text, back on a resume. */
async function applyPreference(preference: Preference): Promise<boolean> {
  if (preference.category !== "marketing_messages") return false;
  const number = numberOf(preference.wa_id);
  const at = timeOf(preference.timestamp);
  if (preference.value === "stop") {
    return recordWhatsAppStop(number, "setting", `${preference.wa_id} ${preference.timestamp}`, at);
  }
  return preference.value === "resume" && recordWhatsAppResume(number, at);
}

/**
 * The fields of a change that the site handles, as Meta names them, which
 * are the ones its webhook is subscribed to (docs/operations.md).
 */
export const WHATSAPP_FIELDS = [
  "messages",
  "user_preferences",
  "message_template_status_update",
  "template_category_update",
  "message_template_quality_update",
  "phone_number_quality_update",
  "account_update",
] as const;

/** Tells staff of a change in `field`, to our number's quality or limit or to our account, each time it's sent. */
function alertStaff(field: (typeof WHATSAPP_FIELDS)[number]): (value: Change) => Promise<number> {
  return async (value) => {
    await notifyAfresh(whatsAppAlert, { nothing: true }, { alert: { field, value } }, undefined);
    return 1;
  };
}

/** What applies a change, by its field: each says how many things it changed. */
export const whatsAppHandlers: Record<(typeof WHATSAPP_FIELDS)[number], (value: Change) => Promise<number>> = {
  messages: async (value) => {
    let applied = 0;
    for (const status of (value.statuses ?? []) as Status[]) applied += Number(await applyStatus(status));
    const names = new Map(
      ((value.contacts ?? []) as Contact[]).map((contact) => [contact.wa_id, contact.profile?.name]),
    );
    for (const message of (value.messages ?? []) as Message[]) {
      applied += Number(await applyMessage(message, names.get(message.from)));
    }
    return applied;
  },
  user_preferences: async (value) => {
    let applied = 0;
    for (const preference of (value.user_preferences ?? []) as Preference[]) {
      applied += Number(await applyPreference(preference));
    }
    return applied;
  },
  message_template_status_update: async (value) => {
    const reason = typeof value.reason === "string" ? value.reason : null;
    return Number(await applyTemplateStatus(String(value.message_template_name), String(value.event), reason));
  },
  template_category_update: async (value) =>
    Number(await applyTemplateStatus(String(value.message_template_name), "", null, String(value.new_category))),
  // https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/message_template_quality_update
  message_template_quality_update: async (value) =>
    Number(await applyTemplateQuality(String(value.message_template_name), String(value.new_quality_score))),
  phone_number_quality_update: alertStaff("phone_number_quality_update"),
  account_update: alertStaff("account_update"),
};

/**
 * What a webhook's call answers, from what each of its changes applied:
 * how many things changed, having counted the replies waiting again if any
 * did, as a message may be one.
 */
export async function whatsAppApplied(each: number[]): Promise<{ applied: number }> {
  const applied = each.reduce((sum, count) => sum + count, 0);
  if (applied) await countBroadcastReplies(undefined);
  return { applied };
}
