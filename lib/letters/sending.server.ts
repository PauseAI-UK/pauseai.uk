import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { campaignBySlug } from "@/lib/content/pauseai-uk/email-your-mp";
import { checkDoc, toHtml, toText } from "./format";
import { query } from "@/lib/server/db.server";
import { isBlocked, sentBy, type Backend, type Purpose } from "@/lib/email/email.server";
import { send } from "@/lib/email/sending.server";
import { gmailAccount } from "@/lib/email/gmail-accounts.server";
import { letterEvent, type ReadLetter, sendLetterVia, transition } from "./lifecycle.server";
import { lettersInbox, proxyAddress } from "./letters-inbox.server";
import { lettersInboxLeftToday, sendByLettersInbox } from "./channels.server";
import { letterProblems } from "./copy";
import type { SupporterCopyState } from "./status";
import { problem } from "@/lib/server/problems.server";
import { mpName, proxyLine } from "./proxies.server";
import { mailbox } from "@/lib/email/mailbox";
import { sendWithCare, type CarefulSend } from "@/lib/email/send-with-care.server";

// Supporters' letters to MPs, sent from the letters inbox
// (lib/letters/letters-inbox.server.ts): the letter, from the supporter's proxy to
// the MP's address, then the supporter's copy, from their proxy to them,
// with Reply-To the MP's proxy, so replying to it reaches only our proxies. Once a
// letter passes the form's checks it's kept, queued, and never deleted for
// failing to send: the request tries at once, and whatever stops it waits,
// with its reason, for the hourly run (sendLetterQueue in queue.server.ts), or, for a blocked
// MP's address, for staff to fix it. One whose send broke off with no answer
// may have gone, so it doesn't wait: it's left sending, for a person to check
// (uncertainLetters).

/**
 * Why a letter, a copy or a relay waits: the letters inbox isn't
 * connected, it's at its daily limit, Gmail refused or couldn't be
 * reached, or the address it's to is blocked.
 */
export type QueueReason = "not_connected" | "daily_limit" | "failed" | "blocked";

/**
 * What became of a letter or a relay that didn't go: it waits, and why; or
 * its send broke off with no answer, so it's left sending, for a person to
 * check, as it may have gone. Only why it waits is ever kept.
 */
export type NotSent = { sent: false; reason: QueueReason | "may-have-gone" };

/** What a letter needs to go, from its rows: who it's from and to, by name, address and proxy, and what it says. */
export type OutgoingLetter = {
  id: number;
  status: string;
  copyState: SupporterCopyState;
  campaign: string;
  subject: string;
  letter: unknown;
  senderName: string;
  senderEmail: string;
  supporterTag: string;
  mpName: string;
  mpEmail: string | null;
  mpTag: string;
};

/** A letter sent from the letters inbox, by its ID. */
export async function outgoingLetter(id: number): Promise<OutgoingLetter | undefined> {
  const [row] = await query<OutgoingLetter>(
    `SELECT l.id::int AS id, l.status, s.copy_state AS "copyState", s.campaign, s.subject, s.letter,
       f.name AS "senderName", f.email AS "senderEmail", sp.tag AS "supporterTag",
       n.name AS "mpName", n.email AS "mpEmail", mp.tag AS "mpTag"
     FROM letters_from_supporters s JOIN letters l USING (id) JOIN form_entries f ON f.id = s.entry_id
       JOIN proxies sp ON sp.id = s.proxy_id JOIN notable_people n ON n.id = l.notable_person_id
       JOIN proxies mp ON mp.notable_person_id = n.id
     WHERE l.id = $1`,
    [id],
  );
  return row;
}

/** The letters inbox as send() takes it. */
export function lettersBackend(): Backend {
  return { name: "gmail", account: lettersInbox()! };
}

/** Why the letters inbox can't send `count` more emails now, if it can't. */
export async function cannotSend(count: number): Promise<QueueReason | undefined> {
  const inbox = lettersInbox();
  if (!inbox || !(await gmailAccount(inbox))) return "not_connected";
  if ((await lettersInboxLeftToday()) < count) return "daily_limit";
  return undefined;
}

/** The Message-ID a letter's email of `purpose` went with, if it went. */
export async function sentMessageId(letterId: number, purpose: Purpose): Promise<string | undefined> {
  const [row] = await query<{ id: string }>(
    `SELECT e.rfc_message_id AS id FROM sends s JOIN email_sends e ON e.send_id = s.id
     WHERE s.letter_id = $1 AND s.purpose = $2 AND s.outcome = 'sent' AND e.rfc_message_id IS NOT NULL
     ORDER BY s.id DESC LIMIT 1`,
    [letterId, purpose],
  );
  return row?.id;
}

/** In-Reply-To and References naming `messageId`, so an email joins its thread; none without one. */
export function threading(messageId: string | undefined) {
  return messageId ? ["In-Reply-To", "References"].map((Name) => ({ Name, Value: `<${messageId}>` })) : undefined;
}

/** The campaign's files, sent with each letter: those in the code's; none for one staff made. */
async function attachments(campaignSlug: string) {
  return Promise.all(
    (campaignBySlug(campaignSlug)?.attachments ?? []).map(async ({ file }) => ({
      Name: file,
      Content: (await readFile(join(process.cwd(), "public", "pauseai-uk", "pdfs", file))).toString("base64"),
      ContentType: "application/pdf",
    })),
  );
}

/** Puts a letter back in the queue, saying why in its history unless it already said so last. */
async function requeue(letterId: number, reason: QueueReason): Promise<NotSent> {
  const [last] = await query<{ status: string; reason: string | null }>(
    `SELECT status, details->>'reason' AS reason FROM letter_events WHERE letter_id = $1 ORDER BY at DESC, id DESC LIMIT 1`,
    [letterId],
  );
  const said = last?.status === "queued" && last.reason === reason;
  await transition(letterId, ["sending"], "queued", said ? {} : { event: "queued", details: { reason } });
  return { sent: false, reason };
}

/**
 * Sends a queued letter, then its copy: to the MP's address as it is now,
 * which may have changed since it was written. Takes the letter first, so
 * a run that's sending it too doesn't. Says whether it went, or what became
 * of it (NotSent).
 */
export async function sendLetter(id: number): Promise<{ sent: true } | NotSent> {
  const [taken] = await transition(id, ["queued"], "sending", { stamp: "taken_at" });
  if (!taken) return { sent: true };
  const result = await sendLetterVia<NotSent>(sendByLettersInbox, {
    id,
    problems: {
      notSentYet: letterProblems.letterNotSent({ letter: id }),
      sentUnrecorded: letterProblems.letterSentUnrecorded({ letter: id }),
      mayHaveGone: letterProblems.letterMayHaveGone({ letter: id }),
    },
    // It never went: back in the queue, so the next run tries again; whoever wrote it is told it's on its way.
    putBack: () => requeue(id, "failed"),
    // It stays sending, so no run sends it again, and its copy waits with it.
    mayHaveGone: () => ({ sent: false, reason: "may-have-gone" }),
    read: () => takenLetter(id),
  });
  if (!result.sent) return result;
  // One that went but couldn't be marked sent stays sending, so it isn't sent twice, and its copy waits with it.
  if (result.recorded) await sendCopy(id);
  return { sent: true };
}

/**
 * A letter sendLetter has taken, as it goes: from the supporter's proxy to
 * the MP's address, by the letters inbox.
 */
async function takenLetter(id: number): Promise<ReadLetter<NotSent>> {
  const letter = (await outgoingLetter(id))!;
  const to = letter.mpEmail;
  return {
    purpose: "letter",
    held: async () => {
      if (!to || (await isBlocked(to))) return requeue(id, "blocked");
      // Room for the copy too, so the two go together.
      const full = await cannotSend(2);
      return full ? requeue(id, full) : undefined;
    },
    message: async () => {
      const doc = checkDoc(letter.letter)!;
      return {
        from: { name: letter.senderName, address: proxyAddress(letter.supporterTag) },
        to: { name: mpName(letter.mpName), address: to! },
        subject: letter.subject,
        text: toText(doc),
        html: toHtml(doc),
        attachments: await attachments(letter.campaign),
        letterId: id,
      };
    },
    sentDetails: (sent) => ({
      from: proxyLine(letter.senderName, letter.supporterTag),
      to,
      messageId: sent.messageId,
      ...sentBy(lettersBackend()),
    }),
    unsent: ({ why }) => {
      switch (why) {
        // Nothing went, whatever stopped it: back in the queue for the next run, which finds a block before it tries.
        case "blocked":
        case "refused":
        case "later":
        // A text's, which the letters inbox never says.
        case "unreachable":
        case "stopped":
        case "held":
          return requeue(id, "failed");
      }
    },
  };
}

/**
 * Sends the supporter their copy of a letter that has gone: the letter,
 * with a line above it saying what it is, from their proxy to them, by
 * name, with Reply-To their MP's proxy, so Reply and Reply all reach the
 * MP through us. Addressed to them, not Bcc'd: mail they're only Bcc'd on
 * is more likely to be filed as junk. Held while their address is
 * blocked; left queued while the letters inbox can't send.
 */
export async function sendCopy(id: number): Promise<void> {
  const [taken] = await query(
    `UPDATE letters_from_supporters s SET copy_state = 'sending', copy_taken_at = now() FROM letters l
     WHERE s.id = $1 AND l.id = s.id AND l.status = 'sent' AND s.copy_state = 'queued' RETURNING s.id`,
    [id],
  );
  if (!taken) return;
  const state = async (copyState: SupporterCopyState) =>
    query("UPDATE letters_from_supporters SET copy_state = $2 WHERE id = $1", [id, copyState]);
  await sendWithCare({
    problems: {
      notSentYet: letterProblems.copyNotSentYet({ letter: id }),
      sentUnrecorded: letterProblems.copySentUnrecorded({ letter: id }),
      mayHaveGone: letterProblems.copyMayHaveGone({ letter: id }),
    },
    send: () => sendTakenCopy(id, state),
    // It went: one that can't be marked sent is left sending, for uncertainLetters to mark uncertain.
    record: async (went) => {
      await state("sent");
      await letterEvent(id, "copy_sent", went);
    },
    // Nothing went: back in the queue, to go next run.
    putBack: async () => void (await state("queued")),
  });
}

/**
 * Sends a copy sendCopy has taken, unless held or left queued (`state`),
 * saying what its event records once it went. One whose send broke off
 * with no answer may have gone, so it's left sending, as one that went and
 * couldn't be marked sent is.
 */
async function sendTakenCopy(
  id: number,
  state: (copyState: SupporterCopyState) => Promise<unknown>,
): Promise<CarefulSend<object, void>> {
  const letter = (await outgoingLetter(id))!;
  if (await isBlocked(letter.senderEmail)) {
    await state("held");
    await letterEvent(id, "copy_held", { to: letter.senderEmail, reason: "blocked" });
    return { unsent: undefined };
  }
  if (await cannotSend(1)) {
    await state("queued");
    return { unsent: undefined };
  }
  const doc = checkDoc(letter.letter)!;
  const line = copy.letterCopy(mpName(letter.mpName));
  const from = proxyLine(letter.senderName, letter.supporterTag);
  const replyTo = proxyLine(mpName(letter.mpName), letter.mpTag);
  const result = await send(
    {
      From: from,
      To: mailbox(letter.senderName, letter.senderEmail),
      ReplyTo: replyTo,
      Subject: letter.subject,
      // The line set apart from the letter: italic and grey, over a rule; in plain text, over a dash.
      TextBody: `${line}\n—\n\n${toText(doc)}`,
      HtmlBody: `<p style="color:#666666"><em>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</em></p><hr style="border:0;border-top:1px solid #dddddd">${toHtml(doc)}`,
      Attachments: await attachments(letter.campaign),
    },
    "letter-copy",
    id,
    { backend: lettersBackend() },
  );
  if (result.sent) {
    const went = { from, to: letter.senderEmail, replyTo, messageId: result.messageId, ...sentBy(result.backend) };
    return { went };
  }
  switch (result.why) {
    // Nothing went: left queued for the next run, which holds it if her address is blocked by then.
    case "blocked":
    case "refused":
    case "later":
      await state("queued");
      return { unsent: undefined };
    case "may-have-gone":
      return { mayHaveGone: undefined };
  }
}

/**
 * Marks as uncertain each letter, of a mailing or from the letters inbox,
 * and each supporter's copy, that a run took to send and left sending, as
 * it may have gone, or not: a person checks, as sending it again could
 * send it twice. Only those left a while, so a run going now isn't caught.
 * A mailing waits for none of them to finish. What it marks is reported as
 * problems of the run, so staff are told to check the Sent mail it would be
 * in: the letters from the letters inbox together, by their IDs, and each
 * copy by its letter's. A mailing's letters go from their mailing's own
 * mailbox, which mailings know, so those it marks are handed to
 * `ofMailings` to report (reportUncertain in lib/mailings/sending.server.ts).
 */
export async function uncertainLetters(ofMailings: (letters: number[]) => Promise<void>): Promise<number> {
  const left = await query<{ id: number; to: string | null; fromInbox: boolean }>(
    `SELECT l.id::int AS id, n.email AS to,
       EXISTS (SELECT 1 FROM letters_from_supporters s WHERE s.id = l.id) AS "fromInbox"
     FROM letters l JOIN notable_people n ON n.id = l.notable_person_id
     WHERE l.status = 'sending' AND l.taken_at < now() - interval '15 minutes' ORDER BY l.id`,
  );
  // Who it may have gone to, as every email's change says; one a run finished meanwhile is left as it is.
  const fromInbox: number[] = [];
  const mailings: number[] = [];
  for (const { id, to, ...letter } of left) {
    const marked = await transition(id, ["sending"], "uncertain", { event: "uncertain", details: { to } });
    (letter.fromInbox ? fromInbox : mailings).push(...marked);
  }
  if (fromInbox.length) problem(letterProblems.lettersUncertain({ letters: fromInbox }));
  if (mailings.length) await ofMailings(mailings);
  const copies = await query<{ id: number; to: string }>(
    `UPDATE letters_from_supporters s SET copy_state = 'uncertain' FROM form_entries f
     WHERE f.id = s.entry_id AND s.copy_state = 'sending' AND s.copy_taken_at < now() - interval '15 minutes'
     RETURNING s.id::int AS id, f.email AS to`,
  );
  for (const { id, to } of copies) {
    await letterEvent(id, "copy_uncertain", { to });
    problem(letterProblems.copyUncertain({ letter: id }));
  }
  return fromInbox.length + mailings.length + copies.length;
}

/**
 * How many days after it was written a letter that bounced, or after it
 * came a relay to the MP that bounced, still goes again once the MP's
 * address works. Past that it never goes, and its sender is told so
 * (tellOfNotResent in queue.server.ts).
 */
export const RESEND_DAYS = 7;

/**
 * Our own short email to a letter's sender, `notice` of copy.notices, from
 * the letters inbox's own address as "PauseAI", in the thread of their
 * copy. `about` is the message in Gmail it's about, when that's a relay
 * and not the letter. Says whether it went. One that didn't, as the
 * letters inbox can't send or Gmail wouldn't take it, is sent by a later
 * run where one sends such a notice again (tellOfBounces and
 * tellOfNotResent in queue.server.ts), which go by the notice in the
 * letter's history. One whose send broke off with no answer may have gone,
 * so the history takes it as told, and no run sends it again.
 */
export async function noticeToSender(
  letterId: number,
  notice: "bounced" | "resent" | "notResent",
  about?: string,
): Promise<boolean> {
  const letter = await outgoingLetter(letterId);
  if (!letter || (await cannotSend(1))) return false;
  const result = await send(
    {
      From: `"PauseAI" <${lettersInbox()}>`,
      To: mailbox(letter.senderName, letter.senderEmail),
      Subject: `Re: ${letter.subject}`,
      TextBody: copy.notices[notice](mpName(letter.mpName)),
      Headers: threading(await sentMessageId(letterId, "letter-copy")),
    },
    "supporter-notice",
    letterId,
    { backend: lettersBackend() },
  );
  if (!result.sent) {
    switch (result.why) {
      case "blocked":
      case "refused":
      case "later":
        return false;
      case "may-have-gone":
        break;
    }
  }
  await letterEvent(letterId, "notice", {
    to: letter.senderEmail,
    notice,
    ...(about ? { gmailMessageId: about } : {}),
    ...sentBy(lettersBackend()),
  });
  return result.sent;
}
