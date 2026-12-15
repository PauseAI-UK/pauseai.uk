import "server-only";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { query } from "@/lib/server/db.server";
import { isBlocked, sentBy } from "@/lib/email/email.server";
import { send } from "@/lib/email/sending.server";
import { letterEvent } from "./lifecycle.server";
import { cannotSend, lettersBackend, outgoingLetter, threading } from "./sending.server";
import { mpName, proxyLine } from "./proxies.server";
import { mailbox } from "@/lib/email/mailbox";

// What happens when an MP's office replies to a supporter whose own address
// bounces: the reply is kept, and its relay held (relays.server.ts), in case staff
// unblock the address. A day on, if it's still held, the office is told,
// once for each letter, as a bounce would have told them. Staff see the
// addresses on Blocked addresses.

/** How long a reply to a supporter is held before their MP's office is told it can't be passed on. */
const HELD_DAYS = 1;

/** The subject of an answer to `subject`: "Re: " before it, unless it has one. */
const answering = (subject: string) => (/^re:/i.test(subject) ? subject : `Re: ${subject}`);

/**
 * Tells the MP's office of each letter whose reply has been held HELD_DAYS
 * for the supporter's blocked address, and whose office hasn't been told:
 * one short email from the supporter's proxy, in the thread of the first
 * reply held, while the letters inbox can send.
 */
export async function tellOfficesOfHeldReplies(): Promise<void> {
  const held = await query<{ letterId: number; messageId: string | null; gmailMessageId: string; subject: string }>(
    `SELECT DISTINCT ON (r.letter_id) r.letter_id::int AS "letterId", m.rfc_message_id AS "messageId",
       m.gmail_message_id AS "gmailMessageId", m.subject
     FROM letter_relays r JOIN letter_replies m ON m.id = r.reply_id
     WHERE r.status = 'held' AND r.reason = 'blocked' AND r.to_supporter
       AND r.created_at < now() - interval '${HELD_DAYS} days'
       AND NOT EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = r.letter_id AND e.status = 'office_told')
     ORDER BY r.letter_id, r.created_at, r.id`,
  );
  for (const { letterId, messageId, gmailMessageId, subject } of held) {
    if (await cannotSend(1)) return;
    const letter = (await outgoingLetter(letterId))!;
    if (!letter.mpEmail || (await isBlocked(letter.mpEmail))) continue;
    const to = mailbox(mpName(letter.mpName), letter.mpEmail);
    const result = await send(
      {
        From: proxyLine(letter.senderName, letter.supporterTag),
        To: to,
        Subject: answering(subject),
        TextBody: copy.notices.office(letter.senderName),
        Headers: threading(messageId ?? undefined),
      },
      "office-notice",
      letterId,
      { backend: lettersBackend() },
    );
    if (!result.sent) {
      switch (result.why) {
        // Nothing went: the next run tries again.
        case "blocked":
        case "refused":
        case "later":
          continue;
        // It may have gone, so the history takes the office as told, and no run sends it again.
        case "may-have-gone":
          break;
      }
    }
    // Naming the reply, so the letter's history shows it under that.
    await letterEvent(letterId, "office_told", { to: letter.mpEmail, gmailMessageId, ...sentBy(lettersBackend()) });
  }
}
