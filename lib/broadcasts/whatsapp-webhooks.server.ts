import "server-only";
import { countBroadcastReplies } from "./reply-notifications.server";
import { notifyAfresh } from "@/lib/email/notify.server";
import { whatsAppAlert } from "./broadcast-notifications.server";
import { config } from "@/lib/server/config.server";
import { signedByMeta } from "@/lib/server/outside-services/whatsapp.server";
import type { HandlersOf, WebhookEvent } from "@/lib/server/webhook-route.server";
import { shaped } from "@/lib/server/outside-services/outside-failure.server";
import type { ProviderOf } from "@/lib/providers";
import { recordTextResume, recordTextStop } from "./text-stops.server";
import { textRefusal } from "./whatsapp-texts.server";
import { applyTemplateQuality, applyTemplateStatus } from "./whatsapp-templates.server";
import { messageWords } from "./whatsapp-messages";
import {
  ENVELOPE,
  numberOf,
  type Preference,
  type Status,
  WHATSAPP_SHAPES,
  type WhatsAppMessage as Message,
} from "./whatsapp-payloads.server";
import { keepStray, receiveWaitingRoomMessage } from "./waiting-room.server";
import { copyAnswered, fileReply, fileReport, fileStop, removeReaction } from "./text-reports.server";

// What WhatsApp's webhook tells us (app/api/whatsapp/route.ts), each change
// by its field: what became of each text sent (delivered, read, failed),
// messages people send us, a stop or resume in WhatsApp's own setting, what
// it decided of a template, and anything about our number or account staff
// should know. What became of a text, and a message, are read from WhatsApp's
// shapes here and filed as every text provider's are
// (./text-reports.server.ts). Meta may send a webhook twice, so each is
// applied once, but for a copy's failure and an alert to staff.

/** The provider this webhook is for. */
const TEXTS = "whatsapp" satisfies ProviderOf<"text">;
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

/** What became of a text of ours, as WhatsApp reports it, filed as every provider's is (fileReport). */
function applyStatus(status: Status): Promise<boolean> {
  const report = { messageId: status.id, number: numberOf(status.recipient_id), at: timeOf(status.timestamp) };
  if (status.status === "delivered" || status.status === "read") {
    return fileReport(TEXTS, { ...report, status: status.status });
  }
  if (status.status !== "failed") return Promise.resolve(false);
  const [error] = status.errors ?? [];
  const said = { code: error?.code ?? null, title: error?.title ?? null };
  return fileReport(TEXTS, { ...report, status: "failed", said, refusal: textRefusal(said.code, said.title ?? "") });
}

/** Whether a message asks to stop: its words say so, whatever their case. */
function asksToStop(message: Message): boolean {
  const words = (message.text?.body ?? "").trim().toLowerCase();
  return message.type === "text" && STOP_WORDS.includes(words);
}

/**
 * A message someone sent us: a stop, if it asks to (fileStop); else the
 * waiting room's, if it is (./waiting-room.server.ts), who it's from named
 * `profileName`; else a reply to the copy it answers (fileReply); else, as
 * it answers no text, a stray chat in the waiting room, for staff to answer
 * there (keepStray). A reaction answers the message it's to; one taken
 * back, which has no emoji, is only marked removed.
 */
async function applyMessage(message: Message, profileName?: string): Promise<boolean> {
  const reactionTo = message.reaction?.message_id ?? null;
  const text = {
    number: numberOf(message.from),
    messageId: message.id,
    at: timeOf(message.timestamp),
    kept: messageWords(message),
    quoted: reactionTo ?? message.context?.id,
    reactionTo,
  };
  if (message.type === "reaction" && !text.kept.body) return removeReaction(text.number, reactionTo, text.at);
  const copyId = await copyAnswered(text.number, text.quoted);
  if (asksToStop(message)) return fileStop(TEXTS, text, copyId);
  if (await receiveWaitingRoomMessage({ ...text, profileName })) return true;
  if (!copyId) return keepStray({ ...text, profileName });
  return fileReply(text, copyId);
}

/** A change to someone's WhatsApp setting for marketing messages: off is a stop of every text, back on a resume. */
async function applyPreference(preference: Preference): Promise<boolean> {
  if (preference.category !== "marketing_messages") return false;
  const number = numberOf(preference.wa_id);
  const at = timeOf(preference.timestamp);
  if (preference.value === "stop") {
    return recordTextStop(TEXTS, number, "setting", `${preference.wa_id} ${preference.timestamp}`, at);
  }
  return preference.value === "resume" && recordTextResume(TEXTS, number, at);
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
