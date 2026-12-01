import "server-only";
import { copy } from "@/lib/content/email-your-mp";
import { query } from "@/lib/server/db.server";
import { isBlocked, sentBy } from "@/lib/email/email.server";
import { send } from "@/lib/email/sending.server";
import { letterEvent } from "./lifecycle.server";
import { cannotSend, lettersBackend, outgoingLetter, threading } from "./sending.server";
import { COPIES_BOUNCED, defineKind, notify, type OpenNotification } from "@/lib/email/notify.server";
import { mpName, proxyLine } from "./proxies.server";
import { nameLine } from "@/lib/server/outside-services/postmark.server";
import { lettersCopy } from "./copy";

// What happens when an MP's office replies to a supporter whose own address
// bounces: the reply is kept, and its relay held (relays.server.ts), in case staff
// unblock the address. A day on, if it's still held, the office is told,
// once for each letter, as a bounce would have told them. And staff hear,
// as news, how many supporters' addresses bounced, and why, to see whether
// the form should check addresses harder.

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
    const to = nameLine(mpName(letter.mpName), letter.mpEmail);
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
    // Naming the reply, so the letter's history shows it under that.
    if (result.sent) {
      await letterEvent(letterId, "office_told", { to: letter.mpEmail, gmailMessageId, ...sentBy(result.backend) });
    }
  }
}

/** The domain of `address`, all an email to staff about it says of it. */
const domainOf = (address: string) => address.slice(address.lastIndexOf("@") + 1).toLowerCase();

/**
 * The supporters' copies that bounced in the notification `n`, each by its
 * address's domain, all an email to staff says of it, and what its server
 * said; and how many replies to supporters are held now. Null for none.
 */
async function bouncedIn({ id }: Pick<OpenNotification, "id">) {
  const bounced = await query<{ email: string; reason: string }>(
    `SELECT e.details->>'email' AS email, e.details->>'reason' AS reason
     FROM notifications n, ${COPIES_BOUNCED} AND n.id = $1 ORDER BY e.at, e.id`,
    [id],
  );
  if (!bounced.length) return null;
  const [{ held }] = await query<{ held: number }>(
    "SELECT count(*)::int AS held FROM letter_relays WHERE status = 'held' AND reason = 'blocked' AND to_supporter",
  );
  return { held, lines: bounced.map(({ email, reason }) => words.line(domainOf(email), reason)) };
}

const words = lettersCopy.notifications.supporterBounces;

/** Supporters' copies that bounced, as news: how many replies are held, and each address's domain and reason. */
export const copiesBounced = defineKind({
  kind: "copies-bounced",
  look: bouncedIn,
  words: ({ held, lines }) => ({
    title: words.title,
    detail: words.detail(held),
    action: words.action,
    href: "/staff/supporters/blocked-addresses",
    extra: [words.each, ...lines],
  }),
  // News, which only Dismiss ends.
  sweep: async () => undefined,
});

/**
 * Counts supporters' copies of their letters that bounced since the last
 * notification of them ended, or in the last day, into the open one,
 * opening one if none is, emailed to the watchers of their letters'
 * campaigns, with links to the site `request` came to.
 */
export async function reportSupporterBounces(request: Request | undefined): Promise<void> {
  const [{ copies }] = await query<{ copies: number }>(
    `SELECT count(*)::int AS copies FROM letter_events
     WHERE status = 'copy_bounced' AND at > coalesce(
       (SELECT max(ended_at) FROM notifications WHERE kind = 'copies-bounced'), now() - interval '1 day')`,
  );
  if (copies) await notify(copiesBounced, { nothing: true }, { copies }, request);
}
