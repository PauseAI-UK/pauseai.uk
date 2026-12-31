import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { countBroadcastReplies } from "./reply-notifications.server";
import { randomUUID } from "node:crypto";
import { SITE_ACTOR } from "./broadcasts";
import type { LetterDoc } from "@/lib/letters/format";
import type { Topic } from "@/lib/supporters/contact-permissions";
import { currentSite } from "@/lib/site-url.server";
import { stopAnswer } from "./whatsapp-template";
import { COPY_PROVIDERS, textBackend } from "./providers.server";
import { query, transaction } from "@/lib/server/db.server";
import { newNumberLink } from "@/lib/supporters/preference-links.server";
import { notifyAfresh } from "@/lib/email/notify.server";
import { whatsAppAlert } from "./broadcast-notifications.server";
import { config } from "@/lib/server/config.server";
import { sendText, signedByMeta } from "@/lib/server/outside-services/whatsapp.server";
import { problem } from "@/lib/server/problems.server";
import type { HandlersOf, WebhookEvent } from "@/lib/server/webhook-route.server";
import { shaped } from "@/lib/server/outside-services/outside-failure.server";
import { numberOf, recordWhatsAppResume, recordWhatsAppStop, stoppedTopics } from "./whatsapp-stops.server";
import { textRefusal, textSent } from "./whatsapp-texts.server";
import { applyTemplateQuality, applyTemplateStatus } from "./whatsapp-templates.server";
import { messageWords } from "./whatsapp-messages";
import {
  ENVELOPE,
  type Preference,
  type Status,
  WHATSAPP_SHAPES,
  type WhatsAppMessage as Message,
} from "./whatsapp-payloads.server";
import { broadcastProblems } from "./copy";
import { keepStray, receiveWaitingRoomMessage, textFailed } from "./waiting-room.server";
import { addSendEvent, textSendBy, type SentMessageKind, type TextSend } from "@/lib/email/sends.server";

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

/** The changes a webhook's body carries, each an event of its field's type. */
export function whatsAppChanges(body: unknown): WebhookEvent[] {
  return shaped("whatsapp", ENVELOPE, body, { asked: "a webhook" })
    .entry.flatMap(({ changes }) => changes)
    .map(({ field, value }) => ({ type: field, event: value }));
}

/** A time WhatsApp gives, in seconds since 1970. */
const timeOf = (seconds: string | number): Date => new Date(Number(seconds) * 1000);

/** The words a person sends to stop, as a text's footer says: compared in lower case, trimmed. */
const STOP_WORDS = ["stop", "unsubscribe"];

/** What WhatsApp said of a failed text of ours: its code and words. */
type Said = { code: number | null; title: string | null };

/**
 * What a failure of a text of ours does, by the message it sent, each
 * keeping it on the text's send. A copy's is WhatsApp's refusal of it, as
 * its send would have said it (applyRefusal, providers.server.ts). Our
 * answer to a reply, if it's the newest, puts their reply back for staff
 * to deal with, as no one has, unless it was an opt-out. A message in the
 * waiting room shows it wasn't delivered, and the link, if it was, counts
 * as not sent (textFailed).
 */
const ON_FAILURE: Record<SentMessageKind | "none", (send: TextSend, status: Status, said: Said) => Promise<void>> = {
  copy: async (send, status, said) => {
    const [copy] = await query<{ id: number; sending: boolean }>(
      `SELECT c.id::int AS id, m.state = 'sending' AS sending
       FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id WHERE c.id = $1`,
      [send.of!.id],
    );
    const refused = {
      id: copy.id,
      address: numberOf(status.recipient_id),
      sending: copy.sending,
      at: timeOf(status.timestamp),
      ref: status.id,
      said,
    };
    await COPY_PROVIDERS.whatsapp.applyRefusal(refused, textRefusal(said.code, said.title ?? ""));
  },
  answer: async (send, status, said) => {
    await addSendEvent(send.id, "failed", timeOf(status.timestamp), said);
    await query(
      `UPDATE broadcast_replies r SET outcome = NULL, dealt_by = NULL, dealt_at = NULL
       FROM broadcast_answers a
       WHERE a.id = $1 AND r.id = a.reply_id AND r.outcome = 'answered' AND NOT EXISTS (
         SELECT 1 FROM broadcast_answers b WHERE b.reply_id = a.reply_id AND b.status = 'sent' AND b.sent_at > a.sent_at)`,
      [send.of!.id],
    );
  },
  "waiting-room": async (send, status, said) => {
    await addSendEvent(send.id, "failed", timeOf(status.timestamp), said);
    await textFailed(send.of!.id);
  },
  none: async (send, status, said) => addSendEvent(send.id, "failed", timeOf(status.timestamp), said),
};

/**
 * What became of a text of ours, kept on its send: delivered, or read,
 * which means delivered too, and a copy's status says delivered; or
 * failed, which does what its message's kind says (ON_FAILURE). A text
 * that isn't ours is left alone.
 */
async function applyStatus(status: Status): Promise<boolean> {
  const send = await textSendBy(status.id);
  if (!send) return false;
  const at = timeOf(status.timestamp);
  if (status.status === "delivered" || status.status === "read") {
    if (send.of?.kind === "copy") {
      await query("UPDATE broadcast_messages SET status = 'delivered' WHERE id = $1 AND status = 'sent'", [send.of.id]);
    }
    if (status.status === "read") await addSendEvent(send.id, "delivered", at);
    await addSendEvent(send.id, status.status, at);
    return true;
  }
  if (status.status !== "failed") return false;
  const [error] = status.errors ?? [];
  await ON_FAILURE[send.of?.kind ?? "none"](send, status, { code: error?.code ?? null, title: error?.title ?? null });
  return true;
}

/**
 * The copy a message from `number` answers: the one it quotes, or whose
 * answer it quotes; else the newest sent to the number.
 */
async function copyAnswered(number: string, quoted: string | undefined): Promise<number | undefined> {
  const [copy] = await query<{ id: number }>(
    `SELECT id FROM (
       SELECT broadcast_message_id::int AS id, 0 AS rank, now() AS at FROM sends
       WHERE provider = 'whatsapp' AND message_id = $2 AND broadcast_message_id IS NOT NULL
       UNION ALL
       SELECT r.message_id::int, 1, now()
       FROM sends s JOIN broadcast_answers a ON a.id = s.broadcast_answer_id JOIN broadcast_replies r ON r.id = a.reply_id
       WHERE s.provider = 'whatsapp' AND s.message_id = $2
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
    const link = (await currentSite()).url(await newNumberLink(number)).toString();
    const words = stopAnswer((await currentOrganisation()).name, topics, link);
    // Our answer to their reply is kept before it goes, so its send is kept with it; one that didn't go is forgotten.
    const [answer] = replyId
      ? await query<{ id: number }>(
          `INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status) VALUES ($1, $2, $3, $4, 'sending')
           RETURNING id::int AS id`,
          [
            replyId,
            randomUUID(),
            SITE_ACTOR,
            JSON.stringify({
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: words }] }],
            } satisfies LetterDoc),
          ],
        )
      : [];
    const text = {
      purpose: "broadcast-answer",
      from: backend.number.number,
      to: number,
      of: answer ? ({ kind: "answer", id: answer.id } as const) : null,
    } as const;
    const { result } = await textSent(text, () => sendText(backend.keys, backend.number.id, number, words));
    if (result.sent) {
      if (answer)
        await query("UPDATE broadcast_answers SET status = 'sent', sent_at = now() WHERE id = $1", [answer.id]);
      return;
    }
    if (answer) await query("DELETE FROM broadcast_answers WHERE id = $1", [answer.id]);
    // One whose send broke off is reported by its send (textSent).
    if (result.why !== "may-have-gone") problem(broadcastProblems.stopNotAnswered());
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
  const reactionTo = message.reaction?.message_id ?? null;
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

/** Tells staff of a change in `field`, to our number's quality or limit or to our account, each time it's sent. */
function alertStaff(
  field: "phone_number_quality_update" | "account_update",
): (value: Record<string, unknown>) => Promise<number> {
  return async (value) => {
    await notifyAfresh(whatsAppAlert, { nothing: true }, { alert: { field, value } });
    return 1;
  };
}

/** What applies a change, by its field: each says how many things it changed. */
export const whatsAppHandlers: HandlersOf<typeof WHATSAPP_SHAPES, number> = {
  messages: async (value) => {
    let applied = 0;
    for (const status of value.statuses ?? []) applied += Number(await applyStatus(status));
    const names = new Map((value.contacts ?? []).map((contact) => [contact.wa_id, contact.profile?.name]));
    for (const message of value.messages ?? []) {
      applied += Number(await applyMessage(message, names.get(message.from)));
    }
    return applied;
  },
  user_preferences: async (value) => {
    let applied = 0;
    for (const preference of value.user_preferences) {
      applied += Number(await applyPreference(preference));
    }
    return applied;
  },
  message_template_status_update: async (value) =>
    Number(await applyTemplateStatus(value.message_template_name, value.event, value.reason ?? null)),
  template_category_update: async (value) =>
    Number(await applyTemplateStatus(value.message_template_name, "", null, value.new_category)),
  message_template_quality_update: async (value) =>
    Number(await applyTemplateQuality(value.message_template_name, value.new_quality_score)),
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
  if (applied) await countBroadcastReplies();
  return { applied };
}
