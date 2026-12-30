import type { Refused } from "@/lib/form-result";
import type { SpamReason } from "@/lib/content/spam-check";

// The waiting room (docs/concepts/broadcasts.md, "The waiting room"), in what
// both the site and the server need: where someone is in it, the message the
// /whatsapp page types for them, and how a message is known to be one
// asking to join.

/**
 * Where someone is: welcomed with no reply yet, held for staff, let in,
 * dismissed for good; or stray, having written to our number without
 * answering a text or asking to join.
 */
export const WAITING_STATES = ["held", "let-in", "dismissed", "asked", "stray"] as const;
export type WaitingState = (typeof WAITING_STATES)[number];

export function isWaitingState(value: string): value is WaitingState {
  return (WAITING_STATES as readonly string[]).includes(value);
}

/** The waiting room's staff page; its tabs are `?show=` a state. */
export const WAITING_ROOM_PATH = "/staff/supporters/waiting-room";

/** A message's bubble in the waiting room, by its ID, for a link to it. */
export const waitingMessageAnchor = (messageId: number) => `message-${messageId}`;

/** The waiting room opened on person `personId`'s row, and, with `messageId`, at that message. */
export function waitingPersonPath(personId: number, messageId?: number): string {
  const path = `${WAITING_ROOM_PATH}?person=${personId}`;
  return messageId === undefined ? path : `${path}#${waitingMessageAnchor(messageId)}`;
}

/** The waiting room page's tab its `show` asks for: held, unless it names another. */
export function waitingStateOf(show: string | undefined): WaitingState {
  return show && isWaitingState(show) ? show : "held";
}

/** A button's code, as it goes in the message it types: "parents", "footer". */
const CODE = /^[a-z0-9-]{1,40}$/;

/** The code for a page with no utm_source, or one that isn't a code. */
export const SITE_CODE = "site";

/** The code a page's utm_source makes: as it is, in lower case, if it can be one; else SITE_CODE. */
export function cameFromCode(utmSource: string | null | undefined): string {
  const code = (utmSource ?? "").trim().toLowerCase();
  return CODE.test(code) ? code : SITE_CODE;
}

/** What the button types for them: words, then the code in brackets, which says where they came from. */
export function joinMessage(words: string, code: string): string {
  return `${words} (${code})`;
}

/** A code in brackets, as the button types it: anywhere in a message that asks to join, else at its end. */
const CODE_IN_BRACKETS = /\(([a-z0-9-]{1,40})\)/i;
const CODE_AT_END = /\(([a-z0-9-]{1,40})\)\s*$/i;

/** "join", "joining", in any case. */
const ASKS_TO_JOIN = /\bjoin/i;

/**
 * Whether a message asks to join, as the button's does, though they may
 * have changed it before sending: "join" anywhere, or the button's code in
 * brackets at its end. Says where they came from: the code, or null where
 * it has none. Undefined for a message that doesn't ask.
 */
export function asksToJoin(words: string): { cameFrom: string | null } | undefined {
  const code = (ASKS_TO_JOIN.test(words) ? CODE_IN_BRACKETS : CODE_AT_END).exec(words)?.[1]?.toLowerCase();
  if (code) return { cameFrom: code };
  return ASKS_TO_JOIN.test(words) ? { cameFrom: null } : undefined;
}

/**
 * What the waiting room's page is answered (app/api/whatsapp/waiting-room):
 * the link that opens a chat with our number, the message typed in it; or
 * why not, the spam check's reason, or "closed" while no community link is
 * set or our number can't be reached.
 */
export type ChatLinkResult = { ok: true; link: string } | Refused<SpamReason | "closed">;

/** Whether a message ends as the button's does, with its code in brackets: "… I'd like to join (parents)". */
export function endsAsTheButtons(words: string): boolean {
  return CODE_AT_END.test(words);
}

/** Words as compared with the button's: in lower case, curly apostrophes straight, each run of spaces one. */
const plain = (words: string) => words.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ");

/** Whether words have a letter or a number in them, not only spaces and punctuation. */
const SAYS_SOMETHING = /[\p{L}\p{N}]/u;

/**
 * Whether a message is only the button's, pressed again: it says something,
 * and once the words the button types (`button`) and any code in brackets
 * are taken out, nothing of their own is left, only spaces and punctuation.
 * A message with no words, as a photo or voice note has, is no button's.
 */
export function onlyTheButtons(words: string, button: string): boolean {
  const rest = plain(words).replace(plain(button), "").replace(new RegExp(CODE_IN_BRACKETS.source, "gi"), "");
  return SAYS_SOMETHING.test(words) && !SAYS_SOMETHING.test(rest);
}

/** A link that opens a WhatsApp chat with `number` (as +447…, or with spaces), `text`, if any, typed in its message box. */
export function chatLink(number: string, text?: string): string {
  const chat = `https://wa.me/${number.replace(/\D/g, "")}`;
  return text ? `${chat}?text=${encodeURIComponent(text)}` : chat;
}

/** A WhatsApp community's or group's invite link, as staff paste it. */
const INVITE_LINK = /^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]+$/;

/** An invite link as pasted, trimmed and without anything after its code (WhatsApp adds `?s=…` when shared), or null if it isn't one. */
export function inviteLink(pasted: string): string | null {
  const link = pasted.trim().replace(/[?#].*$/, "");
  return INVITE_LINK.test(link) ? link : null;
}
