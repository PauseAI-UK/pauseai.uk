import "server-only";
import { query } from "@/lib/server/db.server";
import { tellOfficesOfHeldReplies } from "./held-replies.server";
import { cannotSend, noticeToSender, RESEND_DAYS, sendCopy, sendLetter } from "./sending.server";
import { resendAfterFix, sendRelay, uncertainRelays } from "./relays.server";
import {
  COPIES_DUE as SECOND_COPIES_DUE,
  DUE as SECOND_SENDS_DUE,
  sendSecondCopy,
  sendSecondSend,
  uncertainSecondSends,
} from "./second-send.server";
import { SENDABLE } from "./sendable";

// The letters inbox's hourly run through what waits to go: relays, letters
// and copies (sending.server.ts, relays.server.ts), then what it tells staff,
// senders and MPs' offices of what's waited, bounced or been held.

/**
 * Sends again what bounced to an MP whose address has changed since: each
 * letter or relay to them that bounced, and isn't past RESEND_DAYS, once
 * their address is one that isn't blocked and isn't the one it bounced
 * from (resendAfterFix).
 */
async function resendToChangedAddresses(): Promise<void> {
  const changed = await query<{ id: number }>(
    `SELECT DISTINCT n.id::int AS id FROM notable_people n JOIN letters l ON l.notable_person_id = n.id
     WHERE n.email IS NOT NULL AND NOT EXISTS (SELECT 1 FROM email_blocks b WHERE b.address = n.email_lower)
       AND (EXISTS (SELECT 1 FROM letters_from_supporters s JOIN email_sends e ON e.letter_id = s.id AND e.purpose = 'letter'
                    WHERE s.id = l.id AND s.proxy_id IS NOT NULL AND l.status = 'bounced' AND e.address <> n.email_lower
                      AND l.created_at > now() - interval '${RESEND_DAYS} days')
         OR EXISTS (SELECT 1 FROM letter_relays r JOIN email_sends e ON e.rfc_message_id = r.rfc_message_id
                    WHERE r.letter_id = l.id AND r.status = 'bounced' AND NOT r.to_supporter AND e.address <> n.email_lower
                      AND r.created_at > now() - interval '${RESEND_DAYS} days'))`,
  );
  for (const { id } of changed) await resendAfterFix({ politicianId: id });
}

/** How long after a bounce came a run tells its sender of it, so what brought it has finished telling them itself. */
const BOUNCE_TOLD_MINUTES = 15;

/**
 * Tells the sender of each letter, and each relay to the MP, that bounced
 * and whose sender wasn't told as the bounce came, as the letters inbox
 * couldn't send then or Gmail wouldn't take the notice
 * (lib/letters/bounces.server.ts): once each, while it may still go again
 * (RESEND_DAYS), as the notice says it will. Nothing more is kept to say a
 * notice is owed. It's owed for the bounce (email_problems) of the email
 * the letter went as, or the relay last went as, that the hook tells of (a
 * letter's hard bounce from an address not its sender's, any bounce of a
 * relay's but a soft one), while the letter's history has no such notice
 * since. None while the sender's own address is blocked, when a later run
 * tells them.
 */
async function tellOfBounces(): Promise<void> {
  const within = (column: string) => `${column} > now() - interval '${RESEND_DAYS} days'`;
  /** A bounce of email `e` that the hook tells of (`which`), a while ago, with no notice of it, about `about`, since. */
  const untold = (which: string, about: string) =>
    `EXISTS (SELECT 1 FROM email_problems p WHERE p.message_id = e.message_id AND ${which}
       AND p.at < now() - interval '${BOUNCE_TOLD_MINUTES} minutes'
       AND NOT EXISTS (SELECT 1 FROM letter_events n WHERE n.letter_id = l.id AND n.status = 'notice'
         AND n.details->>'notice' = 'bounced' AND n.details->>'gmailMessageId' ${about} AND n.at >= p.at))`;
  const owed = await query<{ id: number; about: string | null }>(
    `SELECT x.id, x.about FROM (
       SELECT l.id::int AS id, NULL AS about FROM letters l JOIN letters_from_supporters s USING (id)
         JOIN form_entries f ON f.id = s.entry_id JOIN email_sends e ON e.letter_id = l.id AND e.purpose = 'letter'
       WHERE s.proxy_id IS NOT NULL AND l.status = 'bounced' AND ${within("l.created_at")}
         AND ${untold("p.kind = 'hard' AND p.address <> f.email_lower", "IS NULL")}
       UNION
       SELECT l.id::int, m.gmail_message_id FROM letter_relays r JOIN letters l ON l.id = r.letter_id
         JOIN letter_replies m ON m.id = r.reply_id JOIN email_sends e ON e.rfc_message_id = r.rfc_message_id
       WHERE r.status = 'bounced' AND NOT r.to_supporter AND ${within("r.created_at")}
         AND ${untold("p.kind <> 'soft'", "= m.gmail_message_id")}) x
       JOIN letters_from_supporters s ON s.id = x.id JOIN form_entries f ON f.id = s.entry_id
     WHERE NOT EXISTS (SELECT 1 FROM email_blocks b WHERE b.address = f.email_lower)
     ORDER BY x.id, x.about NULLS FIRST`,
  );
  for (const { id, about } of owed) await noticeToSender(id, "bounced", about ?? undefined);
}

/**
 * Tells the sender of each letter, and each relay to the MP, that bounced
 * and is past RESEND_DAYS, that it wasn't sent and won't be: once each. A
 * letter's only if they were told it bounced, and so that it would go
 * again: a soft bounce marks a letter bounced too, and tells nobody. None
 * while the sender's own address is blocked, or the letters inbox can't
 * send, when a later run tells them.
 */
async function tellOfNotResent(): Promise<void> {
  const told = (notice: string, about: string) =>
    `EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = l.id AND e.status = 'notice'
       AND e.details->>'notice' = '${notice}' AND e.details->>'gmailMessageId' ${about})`;
  const past = (column: string) => `${column} <= now() - interval '${RESEND_DAYS} days'`;
  const stale = await query<{ id: number; about: string | null }>(
    `SELECT x.id, x.about FROM (
       SELECT l.id::int AS id, NULL AS about FROM letters l JOIN letters_from_supporters s USING (id)
       WHERE s.proxy_id IS NOT NULL AND l.status = 'bounced' AND ${past("l.created_at")}
         AND ${told("bounced", "IS NULL")} AND NOT ${told("notResent", "IS NULL")}
       UNION ALL
       SELECT l.id::int, m.gmail_message_id FROM letter_relays r JOIN letters l ON l.id = r.letter_id
         JOIN letter_replies m ON m.id = r.reply_id
       WHERE r.status = 'bounced' AND NOT r.to_supporter AND ${past("r.created_at")}
         AND NOT ${told("notResent", "= m.gmail_message_id")}) x
       JOIN letters_from_supporters s ON s.id = x.id JOIN form_entries f ON f.id = s.entry_id
     WHERE NOT EXISTS (SELECT 1 FROM email_blocks b WHERE b.address = f.email_lower)
     ORDER BY x.id, x.about NULLS FIRST`,
  );
  for (const { id, about } of stale) await noticeToSender(id, "notResent", about ?? undefined);
}

/**
 * Sends each of `ids` in turn with `send`, while it's before `until` and the
 * letters inbox has room for `room` more. Returns how many `send` says went.
 */
async function drain(ids: number[], until: number, room: number, send: (id: number) => Promise<boolean>) {
  let sent = 0;
  for (const id of ids) {
    if (Date.now() >= until || (await cannotSend(room))) break;
    if (await send(id)) sent++;
  }
  return sent;
}

/** What a run through the queue sent, and what's left in it. */
export type LetterQueueRun = { sent: number; left: number };

/**
 * Works through the letters inbox's queue, until it's `until` (a time in
 * ms): first marking relays a stopped run left sending as uncertain; then
 * relays waiting to be tried again, so an MP's reply is never held up
 * behind new letters; then letters, oldest first; then copies; then
 * campaigns' second sends that are due (./second-send.server.ts), and
 * their copies. A letter
 * whose MP's address is still blocked is passed over. Stops when the
 * letters inbox can't send; letters waiting too long turn the
 * "letters-queue" health check red. Then tells senders of a bounce they
 * couldn't be told of as it came (tellOfBounces), and of what bounced too
 * long ago to go again (tellOfNotResent);
 * tells MPs' offices of replies held a day for a supporter's bouncing
 * address; and, once a day, reports how often that happens (held-replies.server.ts).
 */
export async function sendLetterQueue(until: number): Promise<LetterQueueRun> {
  await uncertainRelays();
  await uncertainSecondSends();
  await resendToChangedAddresses();
  const ids = async (sql: string) => (await query<{ id: number }>(sql)).map((row) => row.id);
  const relays = await ids("SELECT id::int AS id FROM letter_relays WHERE status = 'queued' ORDER BY created_at, id");
  let sent = await drain(relays, until, 1, async (id) => (await sendRelay(id)).sent);
  const letters = await ids(`${SENDABLE} ORDER BY l.created_at, l.id`);
  sent += await drain(letters, until, 2, async (id) => (await sendLetter(id)).sent);
  const copies = await ids(
    "SELECT s.id::int AS id FROM letters_from_supporters s JOIN letters l USING (id) WHERE s.copy_state = 'queued' AND l.status = 'sent' ORDER BY s.id",
  );
  await drain(copies, until, 1, async (id) => (await sendCopy(id), false));
  const seconds = await ids(`${SECOND_SENDS_DUE} ORDER BY s.id`);
  sent += await drain(seconds, until, 2, sendSecondSend);
  const secondCopies = await ids(`${SECOND_COPIES_DUE} ORDER BY s.id`);
  await drain(secondCopies, until, 1, async (id) => (await sendSecondCopy(id), false));
  const [{ left }] = await query<{ left: number }>(
    `SELECT (SELECT count(*) FROM letter_relays WHERE status = 'queued')
       + (SELECT count(*) FROM letters WHERE status = 'queued')
       + (SELECT count(*) FROM letters_from_supporters s JOIN letters l USING (id) WHERE s.copy_state = 'queued' AND l.status = 'sent')
       + (SELECT count(*) FROM (${SECOND_SENDS_DUE}) AS due)
       + (SELECT count(*) FROM (${SECOND_COPIES_DUE}) AS due) AS left`,
  );
  await tellOfBounces();
  await tellOfNotResent();
  await tellOfficesOfHeldReplies();
  return { sent, left: Number(left) };
}
