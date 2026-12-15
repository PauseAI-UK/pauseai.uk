import "server-only";
import type { Purpose, UnsentEmail } from "@/lib/email/email.server";
import { send } from "@/lib/email/sending.server";
import { sentToday } from "@/lib/email/gmail-accounts.server";
import { mailbox } from "@/lib/email/mailbox";
import type { Attachment } from "@/lib/server/outside-services/postmark.server";
import { LETTERS_DAILY_LIMIT, lettersInbox } from "./letters-inbox.server";

// How a letter, or any message sent to many, goes out: a send of one
// message (SendMessage), and what became of it. A letter is sent by one
// (sendLetterVia in lifecycle.server.ts): a supporter's by the letters
// inbox, here; a mailing's by its Gmail (lib/mailings/channels.server.ts);
// a broadcast's copy by its provider (COPY_PROVIDERS,
// lib/broadcasts/providers.server.ts). Each has a fake for fixture builds,
// the dev server and tests, which writes each message to the outbox
// (lib/server/fixtures/outbox.ts); for email, that's sendEmail's own.

/** One message, as a channel sends it. */
export type ChannelMessage = {
  /**
   * The name it's from, and the account it's sent from; and who it's to. The sender's name may be blank, and
   * someone it's to may have none, as a supporter may: it's then to their address alone (mailbox).
   */
  from: { name: string; address: string };
  to: { name: string | null; address: string };
  subject: string;
  html: string;
  text: string;
  attachments: Attachment[];
  /** The letter it is, for a mailing's. */
  letterId?: number;
  /** The copy of a broadcast it is, kept with the try (email_sends). */
  copyId?: number;
  /** The Message-ID it goes with, without its angle brackets, where what it is has one already. */
  messageId?: string;
  /** Other headers, as they're written: a broadcast's unsubscribe link. */
  headers?: { Name: string; Value: string }[];
  /** Whether it goes even to an address with "Do not email", as an event message's copy does (SendOptions). */
  transactional?: boolean;
};

/**
 * What a message that didn't go came to: what an email's does (UnsentEmail,
 * which says what each means), a text's too, where the provider is
 * WhatsApp; or, for a text alone, WhatsApp refusing it as the number isn't
 * on WhatsApp (`unreachable`), or as the person stopped marketing messages
 * there (`stopped`), or holding it back a day, as they've had enough
 * marketing messages lately (`held`).
 */
export type UnsentMessage = UnsentEmail | { why: "unreachable" } | { why: "stopped" } | { why: "held" };

/** A message that didn't go, and can't have: every UnsentMessage but the one that may have gone. */
export type DidNotGo = Exclude<UnsentMessage, { why: "may-have-gone" }>;

/**
 * A send, with the Message-ID it went with and its Gmail thread, if it had
 * them; or what became of one that didn't go (UnsentMessage).
 */
export type ChannelResult =
  { sent: true; id: string; messageId?: string | null; threadId?: string | null } | ({ sent: false } & UnsentMessage);

/**
 * Whether a message someone asked for once, as a test copy, went, which is
 * all they're told. Nothing sends such a message again but their asking,
 * so one that didn't go and one that may have both say it wasn't sent.
 */
export function wentOnce(result: ChannelResult): boolean {
  if (result.sent) return true;
  switch (result.why) {
    case "blocked":
    case "refused":
    case "later":
    case "may-have-gone":
    case "unreachable":
    case "stopped":
    case "held":
      return false;
  }
}

/** Sends one message for `purpose`, and says what became of it. */
export type SendMessage = (message: ChannelMessage, purpose: Purpose) => Promise<ChannelResult>;

/**
 * Email by the letters inbox, for a supporter's letter to their MP: from
 * the supporter's proxy, "Jane Smith (via PauseAI)", so the MP's reply
 * comes back through us (lib/letters/sending.server.ts).
 */
export const sendByLettersInbox: SendMessage = (message, purpose) =>
  send(
    {
      From: mailbox(`${message.from.name} (via PauseAI)`, message.from.address),
      To: mailbox(message.to.name, message.to.address),
      Subject: message.subject,
      TextBody: message.text,
      HtmlBody: message.html,
      Attachments: message.attachments,
    },
    purpose,
    message.letterId ?? null,
    { backend: { name: "gmail", account: lettersInbox()! } },
  );

/** How many more letters the letters inbox can send today: its own limit, lower than Gmail's. */
export async function lettersInboxLeftToday(): Promise<number> {
  return Math.max(0, LETTERS_DAILY_LIMIT - (await sentToday(lettersInbox()!)));
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** `send`, each at least `gap` ms after the one before, as its provider's pace allows. */
export function paced(send: SendMessage, gap: number): SendMessage {
  let last = 0;
  return async (message, purpose) => {
    await wait(Math.max(0, last + gap - Date.now()));
    last = Date.now();
    return send(message, purpose);
  };
}
