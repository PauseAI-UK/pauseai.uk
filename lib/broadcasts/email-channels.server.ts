import "server-only";
import type { BroadcastSendBy } from "./broadcasts";
import { gmailEmail, postmarkBroadcast } from "@/lib/mailings/channels.server";
import type { MailingChannel } from "@/lib/letters/channels.server";
import { GMAIL_SEND_GAP_MS } from "@/lib/server/outside-services/gmail.server";

// What an email to supporters goes by: one of the channels mailings go by
// (lib/mailings/channels.server.ts), as the broadcast says (send_by). Apart
// from whether a broadcast can be sent, and our WhatsApp number
// (./channels.server.ts), which the pages that write and choose for a
// broadcast read without reaching what sends.

// What sends a message to a supporter once it's written. An email goes by
// one of the channels mailings go by (mailing-channels.ts), as the broadcast
// says (send_by). A text goes by WhatsApp (outside-services/whatsapp.server.ts)
// where its keys are set: on the live site alone, and a fixture build's
// fake. Anywhere else, such as a deploy preview, nothing sends a text, and
// the pages say so.

/** The channel each way of sending an email to supporters goes by, and the gap it keeps between two sends, in ms. */
const EMAIL_CHANNELS: Record<BroadcastSendBy, { channel: MailingChannel; gapMs: number }> = {
  gmail: { channel: gmailEmail, gapMs: GMAIL_SEND_GAP_MS },
  // Postmark asks for no more than 20,000 an hour on a broadcast stream's first day
  // (https://postmarkapp.com/support/article/can-i-send-bulk-emails). 180ms apart is 333 a minute, 20,000 an hour
  // sending without a break; as the sending runs about 12 minutes in each 15 (RUN_MS in
  // netlify/functions/run-job-background), about 16,000 an hour in all.
  postmark: { channel: postmarkBroadcast, gapMs: 180 },
};

/** What an email to supporters goes by, and its pace. */
export function broadcastEmailChannel(sendBy: BroadcastSendBy): { channel: MailingChannel; gapMs: number } {
  return EMAIL_CHANNELS[sendBy];
}
