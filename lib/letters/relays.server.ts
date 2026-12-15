import "server-only";
import { gunzipSync } from "node:zlib";
import type { LetterEvent, RelayStatus } from "./status";
import { query } from "@/lib/server/db.server";
import { isBlocked, sentBy, type SendResult } from "@/lib/email/email.server";
import { send } from "@/lib/email/sending.server";
import {
  cannotSend,
  lettersBackend,
  noticeToSender,
  outgoingLetter,
  RESEND_DAYS,
  sendCopy,
  sendLetter,
  sentMessageId,
  type NotSent,
  type QueueReason,
} from "./sending.server";
import { letterEvent, transition } from "./lifecycle.server";
import { isLettersInboxAddress } from "./letters-inbox.server";
import { relayMime } from "@/lib/server/mime.server";
import { letterReply } from "@/lib/server/outside-services/blobs.server";
import { letterProblems } from "./copy";
import { problem } from "@/lib/server/problems.server";
import { mpName, proxyLine } from "./proxies.server";
import { mailbox } from "@/lib/email/mailbox";
import { sendWithCare, type CarefulSend } from "@/lib/email/send-with-care.server";

// Relays: each message the MP's office or the supporter sends through a
// proxy, kept whole (letter_replies), sent on to the other side from the
// sender's proxy. The same message, byte for byte: its subject and MIME
// body, with only the headers ours (relayMime). Recorded as sending before
// it goes and sent after, so a run that stops between the two leaves it
// uncertain, for a person to check, rather than sending it twice.

/** The most relays a letter has in an hour and in a day, so a loop of automatic replies stops after a few. */
export const RELAY_CAP = { hour: 5, day: 20 };

/** Whether a letter has had as many relays as RELAY_CAP allows, in the last hour or day. */
export async function overRelayCap(letterId: number): Promise<boolean> {
  const [{ hour, day }] = await query<{ hour: number; day: number }>(
    `SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS hour, count(*)::int AS day
     FROM letter_relays WHERE letter_id = $1 AND created_at > now() - interval '1 day'`,
    [letterId],
  );
  return hour >= RELAY_CAP.hour || day >= RELAY_CAP.day;
}

/** A relay's letter, and the message it relays, as Gmail knows it. */
async function relayed(relayId: number): Promise<{ letterId: number; gmailMessageId: string }> {
  const [relay] = await query<{ letterId: number; gmailMessageId: string }>(
    `SELECT r.letter_id::int AS "letterId", m.gmail_message_id AS "gmailMessageId"
     FROM letter_relays r JOIN letter_replies m ON m.id = r.reply_id WHERE r.id = $1`,
    [relayId],
  );
  return relay;
}

/** A relay's history event: `status`, with whom it's to and the message it relays. */
async function relayEvent(relayId: number, status: LetterEvent, details: object = {}) {
  const relay = await relayed(relayId);
  await letterEvent(relay.letterId, status, { ...details, gmailMessageId: relay.gmailMessageId });
}

async function setStatus(relayId: number, status: RelayStatus, reason: string | null = null) {
  await query("UPDATE letter_relays SET status = $2, reason = $3 WHERE id = $1", [relayId, status, reason]);
}

/** Puts a relay back in the queue, saying why in the history unless it was waiting for the same reason. */
async function requeue(relayId: number, to: string, reason: QueueReason, was: string | null) {
  await setStatus(relayId, "queued", reason);
  if (was !== reason) await relayEvent(relayId, "relay_queued", { to, reason });
  return { sent: false as const, reason };
}

/**
 * Sends a queued relay: to the supporter from their MP's proxy, joining
 * the thread of their copy; or to the MP's address as it is now from the
 * supporter's proxy, naming the letter. Held while the address it's to is
 * blocked; left queued while the letters inbox can't send. Says whether it
 * went, and of one it took that didn't, what became of it (NotSent).
 */
export async function sendRelay(relayId: number): Promise<{ sent: boolean; reason?: NotSent["reason"] }> {
  const [relay] = await query<{
    letterId: number;
    toSupporter: boolean;
    blobKey: string;
    reason: string | null;
    autoReply: boolean;
  }>(
    `UPDATE letter_relays r SET status = 'sending' FROM letter_replies m
     WHERE r.id = $1 AND r.status = 'queued' AND m.id = r.reply_id
     RETURNING r.letter_id::int AS "letterId", r.to_supporter AS "toSupporter", m.blob_key AS "blobKey", r.reason,
       (SELECT 1 FROM letter_events e WHERE e.letter_id = r.letter_id AND e.status = 'auto_reply'
        AND e.details->>'gmailMessageId' = m.gmail_message_id) IS NOT NULL AS "autoReply"`,
    [relayId],
  );
  if (!relay) return { sent: false };
  const result = await sendWithCare<RelayWent, NotSent>({
    problems: {
      notSentYet: letterProblems.relayNotSentYet({ relay: relayId }),
      sentUnrecorded: letterProblems.relaySentUnrecorded({ relay: relayId }),
      mayHaveGone: letterProblems.relayMayHaveGone({ relay: relayId }),
    },
    send: () => sendTakenRelay(relayId, relay),
    // It went: one that can't be marked sent is left sending, for uncertainRelays to mark uncertain.
    record: async ({ result, from, to }) => {
      await query(
        "UPDATE letter_relays SET status = 'sent', reason = NULL, sent_at = now(), rfc_message_id = $2 WHERE id = $1",
        [relayId, result.messageId],
      );
      await relayEvent(relayId, "relayed", { from, to, messageId: result.messageId, ...sentBy(result.backend) });
    },
    // Nothing went: back in the queue, to go next run.
    putBack: async () => {
      await setStatus(relayId, "queued", "failed");
      return { sent: false, reason: "failed" };
    },
  });
  return result.sent ? { sent: true } : result;
}

/** A relay that went: what Gmail said of it, and whom it was from and to. */
type RelayWent = { result: Extract<SendResult, { sent: true }>; from: string; to: string };

/**
 * Sends a relay sendRelay has taken, unless held or left queued, saying
 * what it went with, or why it waits or is held. One whose send broke off
 * with no answer may have gone, so it's left sending, as one that went and
 * couldn't be marked sent is.
 */
async function sendTakenRelay(
  relayId: number,
  relay: { letterId: number; toSupporter: boolean; blobKey: string; reason: string | null; autoReply: boolean },
): Promise<CarefulSend<RelayWent, NotSent>> {
  const letter = (await outgoingLetter(relay.letterId))!;
  const [from, to, toName, thread] = relay.toSupporter
    ? [proxyLine(mpName(letter.mpName), letter.mpTag), letter.senderEmail, letter.senderName, "letter-copy" as const]
    : [
        proxyLine(letter.senderName, letter.supporterTag),
        letter.mpEmail ?? "",
        mpName(letter.mpName),
        "letter" as const,
      ];
  const toLine = mailbox(toName, to);
  if (!to || isLettersInboxAddress(to) || (await isBlocked(to))) {
    await setStatus(relayId, "held", "blocked");
    await relayEvent(relayId, "relay_held", { to, reason: "blocked" });
    return { unsent: { sent: false, reason: "blocked" } };
  }
  const full = await cannotSend(1);
  if (full) return { unsent: await requeue(relayId, to, full, relay.reason) };
  const original = gunzipSync((await letterReply(relay.blobKey))!);
  const references = await sentMessageId(relay.letterId, thread);
  const result = await send({ From: from, To: toLine, Subject: "", TextBody: "" }, "relay", relay.letterId, {
    backend: lettersBackend(),
    raw: (messageId, date) =>
      relayMime(original, [
        ["From", from],
        ["To", toLine],
        ["Date", date.toUTCString()],
        ["Message-ID", `<${messageId}>`],
        ...(references
          ? ([
              ["In-Reply-To", `<${references}>`],
              ["References", `<${references}>`],
            ] as [string, string][])
          : []),
      ]),
  });
  if (result.sent) return { went: { result, from, to } };
  switch (result.why) {
    // Nothing went: back in the queue for the next run, which holds it if its address is blocked by then.
    case "blocked":
    case "refused":
    case "later":
      return { unsent: await requeue(relayId, to, "failed", relay.reason) };
    case "may-have-gone":
      return { mayHaveGone: { sent: false, reason: "may-have-gone" } };
  }
}

/**
 * Records a relay of a kept message, to the supporter or to the MP, and
 * sends it at once if it can. Returns its ID.
 */
export async function relay(letterId: number, replyId: number, toSupporter: boolean): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO letter_relays (letter_id, reply_id, to_supporter, status) VALUES ($1, $2, $3, 'queued')
     RETURNING id::int AS id`,
    [letterId, replyId, toSupporter],
  );
  await sendRelay(id);
  return id;
}

/**
 * Marks as uncertain each relay a run left sending, as it may have gone,
 * or not: a person checks, as sending it again could send it twice.
 * Only those left a while, so a run going now isn't caught. Each is
 * reported as a problem of the run, so staff are told to check the letters
 * inbox's Sent mail.
 */
export async function uncertainRelays(): Promise<number> {
  const left = await query<{ id: number; to: string | null }>(
    `UPDATE letter_relays r SET status = 'uncertain' FROM letters l
       JOIN letters_from_supporters s USING (id) JOIN form_entries f ON f.id = s.entry_id
       JOIN notable_people n ON n.id = l.notable_person_id
     WHERE r.letter_id = l.id AND r.status = 'sending' AND r.created_at < now() - interval '15 minutes'
     RETURNING r.id::int AS id, CASE WHEN r.to_supporter THEN f.email ELSE n.email END AS to`,
  );
  // Who it may have gone to, as every email's change says.
  for (const { id, to } of left) {
    await relayEvent(id, "relay_uncertain", { to });
    problem(letterProblems.relayUncertain({ relay: id }));
  }
  return left.length;
}

/**
 * After a bounce of relay `relayId` to the MP: marks it bounced, and tells
 * the supporter, naming the message. If that can't go now, a later run
 * tells them (tellOfBounces in queue.server.ts).
 */
export async function relayBounced(relayId: number, letterId: number): Promise<void> {
  await setStatus(relayId, "bounced");
  await noticeToSender(letterId, "bounced", (await relayed(relayId)).gmailMessageId);
}

/**
 * Once an address works again (staff unblocked it, or an MP's changed):
 * every letter and relay to the MP at `address`, or to `politicianId`,
 * that bounced, or waits on the block, goes back in the queue and is sent,
 * to the address the MP has now; the supporter is told once it has gone,
 * if they were told it bounced. Not one that bounced and is past
 * RESEND_DAYS, which never goes again (tellOfNotResent in queue.server.ts). Copies and relays
 * to a supporter at `address` held for the block go too.
 */
export async function resendAfterFix(fix: { address?: string; politicianId?: number }): Promise<void> {
  const params = [fix.address?.toLowerCase() ?? null, fix.politicianId ?? null];
  const toMp = "(n.email_lower = $1 OR n.id = $2)";
  const toSupporter = "f.email_lower = $1";
  const RESEND_SINCE = `now() - interval '${RESEND_DAYS} days'`;
  const FROM = `letters l JOIN letters_from_supporters s USING (id) JOIN notable_people n ON n.id = l.notable_person_id
    JOIN form_entries f ON f.id = s.entry_id`;
  await query(
    `UPDATE letters_from_supporters SET copy_state = 'queued'
     WHERE copy_state = 'held' AND id IN (SELECT l.id FROM ${FROM} WHERE ${toSupporter})`,
    [params[0]],
  );
  const letters = await query<{ id: number; told: boolean }>(
    `SELECT l.id::int AS id, EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = l.id AND e.status = 'notice'
       AND e.details->>'notice' = 'bounced') AS told
     FROM ${FROM} WHERE s.proxy_id IS NOT NULL AND ${toMp}
       AND (l.status = 'queued' OR (l.status = 'bounced' AND l.created_at > ${RESEND_SINCE})) ORDER BY l.id`,
    params,
  );
  for (const letter of letters) {
    await transition(letter.id, ["bounced", "queued"], "queued");
    const sent = await sendLetter(letter.id);
    if (sent.sent && letter.told) await noticeToSender(letter.id, "resent");
  }
  const copies = await query<{ id: number }>(
    `SELECT l.id::int AS id FROM ${FROM} WHERE s.copy_state = 'queued' AND l.status = 'sent' AND ${toSupporter}`,
    [params[0]],
  );
  for (const { id } of copies) await sendCopy(id);
  const relays = await query<{ id: number; letterId: number; status: RelayStatus }>(
    `SELECT r.id::int AS id, r.letter_id::int AS "letterId", r.status
     FROM letter_relays r JOIN ${FROM} ON l.id = r.letter_id
     WHERE (r.status = 'held' OR (r.status = 'bounced' AND r.created_at > ${RESEND_SINCE}))
       AND ((NOT r.to_supporter AND ${toMp}) OR (r.to_supporter AND ${toSupporter}))
     ORDER BY r.id`,
    params,
  );
  for (const each of relays) {
    await setStatus(each.id, "queued");
    const sent = await sendRelay(each.id);
    if (sent.sent && each.status === "bounced") await noticeToSender(each.letterId, "resent");
  }
}
