import "server-only";
import { send } from "@/lib/email/sending.server";
import { GMAIL_DAILY_LIMIT, sentToday } from "@/lib/email/gmail-accounts.server";
import type { SendMessage } from "@/lib/letters/channels.server";
import { mailbox } from "@/lib/email/mailbox";
import { siteMailbox } from "@/lib/organisations";
import { currentOrganisation } from "@/lib/server/organisation.server";

// How a mailing's letters and a broadcast's emails go out, as a letter's do
// (SendMessage, lib/letters/channels.server.ts): by Postmark, for test copies
// and broadcasts, and by a staff member's Gmail, for mailings and broadcasts.

/**
 * Email by Postmark, from the organisation's noreply in the sender's name,
 * with replies to them: a mailing's test copy, where the Gmail it's from
 * isn't connected.
 */
export const sendTestByPostmark: SendMessage = async (message, purpose) =>
  send(
    {
      From: mailbox(message.from.name, siteMailbox(await currentOrganisation(), "noreply")),
      ReplyTo: mailbox(message.from.name, message.from.address),
      To: mailbox(message.to.name, message.to.address),
      Subject: message.subject,
      TextBody: message.text,
      HtmlBody: message.html,
      Attachments: message.attachments,
      Tag: purpose,
    },
    purpose,
  );

/**
 * Email by a staff member's connected Gmail, from their own address, as a
 * person writes: one letter at a time, kept in their Sent mail, with
 * replies coming back to them. Its bounces are read from the mailbox
 * (gmail-reading.server.ts), not reported.
 */
export const sendByGmail: SendMessage = (message, purpose) =>
  send(
    {
      // Without a name, Gmail sends it in the account's own.
      From: mailbox(message.from.name, message.from.address),
      To: mailbox(message.to.name, message.to.address),
      Subject: message.subject,
      TextBody: message.text,
      HtmlBody: message.html,
      Attachments: message.attachments,
      Headers: message.headers,
    },
    purpose,
    message.letterId ?? null,
    {
      backend: { name: "gmail", account: message.from.address },
      messageId: message.messageId,
      copyId: message.copyId,
      transactional: message.transactional,
    },
  );

/** How many more emails the connected Gmail `from` can send today, under GMAIL_DAILY_LIMIT. */
export async function gmailLeftToday(from: string): Promise<number> {
  return Math.max(0, GMAIL_DAILY_LIMIT - (await sentToday(from)));
}

/** What a mailing's letters go by: its Gmail's send, and how many more it can send today. */
export type GmailSends = { send: SendMessage; remainingToday: (from: string) => Promise<number> };

export const GMAIL_SENDS: GmailSends = { send: sendByGmail, remainingToday: gmailLeftToday };

/**
 * Email by Postmark's broadcast stream, for a broadcast to supporters: from
 * the address it's written from, with no limit of ours on how many a day.
 * Its bounces and complaints come by Postmark's webhooks
 * (lib/email/postmark-webhooks.server.ts), which go by the copy's own ID.
 */
export const sendByPostmarkBroadcast: SendMessage = (message, purpose) =>
  send(
    {
      From: mailbox(message.from.name, message.from.address),
      To: mailbox(message.to.name, message.to.address),
      Subject: message.subject,
      TextBody: message.text,
      HtmlBody: message.html,
      Attachments: message.attachments,
      Headers: message.headers,
      TrackLinks: "None",
      Tag: purpose,
    },
    purpose,
    null,
    {
      stream: "broadcast",
      messageId: message.messageId,
      copyId: message.copyId,
      transactional: message.transactional,
    },
  );
