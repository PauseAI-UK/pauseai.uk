import "server-only";
import { fieldsIn, type MailingDoc, type MailingRecipientValues } from "@/lib/mailings/doc";
import { paramName } from "./whatsapp-template";
import type { ChannelResult, DidNotGo } from "@/lib/letters/channels.server";
import type { TemplateParam, WhatsAppSend } from "@/lib/server/outside-services/whatsapp.server";
import type { Purpose } from "@/lib/email/purposes";
import { problem } from "@/lib/server/problems.server";
import { broadcastProblems } from "./copy";

// Sending a text by its template (lib/broadcasts/whatsapp-template.ts): each person's
// words for its fields, and what became of a send. A template's words are
// the same for everyone, so a text has fields but no parts for only some.

/** The words of each of a text's fields for one person, or as an example, as a send or a template gives them. */
export function templateParams(body: MailingDoc, recipient: MailingRecipientValues): TemplateParam[] {
  return fieldsIn(body).map((field) => ({ name: paramName(field), text: recipient.values[field] ?? "" }));
}

/**
 * The name a template is sent to WhatsApp by: its own, in the lower case,
 * digits and underscores WhatsApp allows, then its ID, so two of the same
 * name don't clash.
 */
export function metaName(name: string, id: number): string {
  const words = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 400);
  return words ? `${words}_${id}` : `text_${id}`;
}

/**
 * WhatsApp's error codes for a message it refused, by what we do about it
 * (https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes):
 * the number can't be reached, as far as we can tell for a while
 * (unreachable.server.ts); the person stopped marketing messages; the
 * person has had enough marketing messages lately, so try in a day; we've
 * sent too many too fast, our number is limited, the template is paused, or
 * WhatsApp can't take messages just now, so try later, as it passes by
 * itself; or our access token expired (190), or the template is disabled
 * for good, so try later, once someone has fixed it.
 */
export const WHATSAPP_ERRORS = {
  unreachable: 131026,
  stopped: 131050,
  held: 131049,
  later: [130429, 131056, 131048, 80007, 132015, 131016],
  fix: [190, 132016],
} as const;

/** What WhatsApp refusing a text with error `code` comes to, as a send says it or its webhook later does. */
export function textRefusal(code: number | null, reason: string): DidNotGo {
  if (code === WHATSAPP_ERRORS.unreachable) return { why: "unreachable" };
  if (code === WHATSAPP_ERRORS.stopped) return { why: "stopped" };
  if (code === WHATSAPP_ERRORS.held) return { why: "held" };
  if ((WHATSAPP_ERRORS.later as readonly (number | null)[]).includes(code)) {
    return { why: "later", fixNeeded: false, detail: reason };
  }
  if ((WHATSAPP_ERRORS.fix as readonly (number | null)[]).includes(code)) {
    return { why: "later", fixNeeded: true, detail: reason };
  }
  return { why: "refused", detail: reason };
}

/** What a send WhatsApp answered was, as sending keeps it. */
export function textResult(send: WhatsAppSend): ChannelResult {
  return send.sent ? { sent: true, id: send.id } : { sent: false, ...textRefusal(send.code, send.reason) };
}

/**
 * Sends a text of `purpose` with `send`, and says what became of it. WhatsApp's
 * binding gives back what WhatsApp answered and throws anything else
 * (lib/server/outside-services/whatsapp.server.ts), so a send that throws
 * broke off with no answer, and WhatsApp may have taken the text by then.
 * That's reported as WhatsApp's failure, and it may have gone: never sent twice.
 */
export async function textSent(purpose: Purpose, send: () => Promise<WhatsAppSend>): Promise<ChannelResult> {
  try {
    return textResult(await send());
  } catch (error) {
    problem(broadcastProblems.textNotSent({ purpose }), error);
    return { sent: false, why: "may-have-gone" };
  }
}
