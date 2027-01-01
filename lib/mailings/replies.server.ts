import "server-only";
import { mailbox } from "@/lib/email/mailbox";
import { answerSubject } from "@/lib/email-parsing/subjects";
import { gmailAccess } from "@/lib/email/gmail-access.server";
import { send } from "@/lib/email/sending.server";
import { sendWithCare, type CarefulSend } from "@/lib/email/send-with-care.server";
import { checkDoc, isBlank, toHtml, toText } from "@/lib/letters/format";
import { keepReply, markNeedsNothing } from "@/lib/letters/replies.server";
import { logChange } from "@/lib/server/audit.server";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import { gmailMessageHeaders } from "@/lib/server/outside-services/gmail.server";
import { replyToCheck } from "@/lib/letters/copy-states";
import type { AnswerResult } from "./answers";
import { mailingProblems } from "./copy";
import { watch } from "@/lib/notifications/watchers.server";
import { countMailingReplies } from "./reply-notifications.server";

// What staff do with a politician's reply to a mailing's letter, on the
// letter's page. A reply waits for them (replyToCheck in
// lib/letters/copy-states.ts) until something deals with it: Nothing to do,
// pressed on it or a later one; our answer, sent here or written in the
// mailbox's Gmail; or the politician's answer to the mailing's ask set
// since. An answer here goes by Gmail from the mailbox the reply came to,
// as the mailing's From name, in the reply's thread there, naming the reply
// and our letter (In-Reply-To, References), so it's in that mailbox's Sent
// and the office's conversation. Only a shared mailbox, the policy team's,
// can be answered from by any staff member; one of a person's own, only by
// that person. Reading the mailbox skips our own sends
// (gmail-reading.server.ts, isOurs), so the answer is kept on the letter as
// it goes.

/** Whether staff member `staff` may answer from mailbox `account`: the policy team's, or their own. */
export function canAnswerFrom(account: string, staff: string): boolean {
  const mailbox = account.toLowerCase();
  return mailbox === config.policyInbox || mailbox === staff.toLowerCase();
}

/**
 * The politician's replies on a mailing's letter `letterId` that its page
 * puts buttons under, each with the mailbox it came to: the one waiting for
 * staff, their latest while any waits (replyToCheck), or null if none
 * waits; and their latest that can be answered, read from Gmail, or null
 * for none, which our answer or follow-up answers, whatever has been done
 * about it; and whether staff member `staff` can answer from its mailbox.
 */
export async function replyWaiting(
  letterId: number,
  staff: string,
): Promise<{
  waiting: { id: number; account: string } | null;
  latest: { id: number; account: string } | null;
  canAnswer: boolean;
}> {
  const latestOf = (where: string) =>
    query<{ id: number; account: string }>(
      `SELECT r.id::int AS id, r.account FROM letter_replies r
         JOIN letters_from_pauseai p ON p.id = r.letter_id JOIN mailings m ON m.id = p.mailing_id
       WHERE r.letter_id = $1 AND ${where}
       ORDER BY r.at DESC, r.id DESC LIMIT 1`,
      [letterId],
    );
  const [[waiting], [latest]] = await Promise.all([
    latestOf(replyToCheck("m.ask")),
    latestOf("NOT r.from_us AND r.gmail_thread_id IS NOT NULL"),
  ]);
  return {
    waiting: waiting ?? null,
    latest: latest ?? null,
    canAnswer: Boolean(latest && canAnswerFrom(latest.account, staff)),
  };
}

/**
 * Marks reply `replyId` to a mailing's letter, and so those before it, as
 * needing nothing, by staff member `by` (markNeedsNothing in
 * lib/letters/replies.server.ts), and counts the mailings' replies waiting
 * again. Says whether it did.
 */
export async function markNothingToDo(replyId: number, by: string): Promise<boolean> {
  const marked = await markNeedsNothing(replyId, by, "pauseai");
  if (marked) await countMailingReplies();
  return marked;
}

/** A reply to answer, as kept, with what the answer names: our letter's Message-ID. */
type Answering = {
  letterId: number;
  mailingId: number;
  account: string;
  threadId: string;
  rfcMessageId: string | null;
  letterMessageId: string | null;
  to: string;
  toName: string;
  subject: string;
  fromName: string | null;
};

/** The headers a kept message is read by (keepReply). */
const KEPT_HEADERS = ["From", "To", "Cc", "Reply-To", "Subject", "Message-ID"];

/**
 * Sends staff member `by`'s answer, `body`, to reply `replyId` to a
 * mailing's letter, once for each `draftId`: a second press of Send finds it
 * sent, or sending. One that fails is forgotten, so it can be sent again.
 * One whose send broke off with no answer may have gone, so it's kept and
 * said to be sent, never sent again, and the reply still waits.
 * Sent, it's kept on the letter as ours, which deals with the reply and
 * those before it, and the replies waiting are counted again. A reply staff member `by` can't answer from its mailbox
 * (canAnswerFrom), or not read from Gmail, is gone, as the page offers no
 * answer to it.
 */
export async function answerLetterReply(
  replyId: number,
  draftId: string,
  body: unknown,
  by: string,
): Promise<AnswerResult> {
  const doc = checkDoc(body);
  if (!doc || isBlank(doc)) return { sent: false, reason: "blank" };
  const [reply] = await query<Answering>(
    `SELECT r.letter_id::int AS "letterId", p.mailing_id::int AS "mailingId", r.account, r.gmail_thread_id AS "threadId",
       r.rfc_message_id AS "rfcMessageId", r.from_address AS to, r.from_name AS "toName", r.subject,
       coalesce(nullif(m.from_name, ''), (SELECT g.name FROM gmail_connections g WHERE g.email = r.account))
         AS "fromName",
       (SELECT e.rfc_message_id FROM sends s JOIN email_sends e ON e.send_id = s.id WHERE s.letter_id = r.letter_id AND s.outcome = 'sent'
        ORDER BY s.id DESC LIMIT 1) AS "letterMessageId"
     FROM letter_replies r JOIN letters_from_pauseai p ON p.id = r.letter_id JOIN mailings m ON m.id = p.mailing_id
     WHERE r.id = $1 AND NOT r.from_us AND r.gmail_thread_id IS NOT NULL`,
    [replyId],
  );
  if (!reply || !canAnswerFrom(reply.account, by)) return { sent: false, reason: "gone" };
  const [answer] = await query<{ id: number }>(
    `INSERT INTO letter_answers (reply_id, draft_id, sent_by) VALUES ($1, $2, $3)
     ON CONFLICT (org_id, draft_id) DO NOTHING RETURNING id::int AS id`,
    [replyId, draftId, by.toLowerCase()],
  );
  if (!answer) return { sent: true };
  // Our letter, then the reply, as a mail app writes References; it answers the last.
  const thread = [reply.letterMessageId, reply.rfcMessageId]
    .filter((id): id is string => Boolean(id))
    .map((id) => `<${id}>`);
  const gone = () => query("DELETE FROM letter_answers WHERE id = $1", [answer.id]);
  const result = await sendWithCare<{ id: string }, AnswerResult>({
    problems: {
      notSentYet: mailingProblems.answerNotSentYet({ reply: replyId }),
      sentUnrecorded: mailingProblems.answerSentUnrecorded({ reply: replyId }),
      mayHaveGone: mailingProblems.answerMayHaveGone({ reply: replyId }),
    },
    send: async (): Promise<CarefulSend<{ id: string }, AnswerResult>> => {
      const sent = await send(
        {
          From: mailbox(reply.fromName, reply.account),
          To: mailbox(reply.toName, reply.to),
          Subject: answerSubject(reply.subject),
          TextBody: toText(doc),
          HtmlBody: toHtml(doc),
          Headers: thread.length
            ? [
                { Name: "In-Reply-To", Value: thread.at(-1)! },
                { Name: "References", Value: thread.join(" ") },
              ]
            : [],
        },
        "mailing-answer",
        reply.letterId,
        { backend: { name: "gmail", account: reply.account }, threadId: reply.threadId },
      );
      if (sent.sent) return { went: sent };
      switch (sent.why) {
        // Nothing went: gone, so it can be sent again.
        case "blocked":
          await gone();
          return { unsent: { sent: false, reason: "blocked" } };
        case "refused":
        case "later":
          await gone();
          return { unsent: { sent: false, reason: "failed" } };
        // It may have gone, so it's kept, as one that went and couldn't be put on the letter is: the reply still
        // waits, staff are told to check before sending again, and a second press of Send sends nothing.
        case "may-have-gone":
          return { mayHaveGone: { sent: true } };
      }
    },
    // It went: if it can't be put on the letter, the reply still waits, and staff are told to check before sending again.
    record: async (sent) => {
      await logChange(by, "answer letter reply", { replyId, letterId: reply.letterId, answerId: answer.id });
      await watch({ mailing: reply.mailingId }, by, "answered");
      const token = await gmailAccess(reply.account);
      await keepReply(reply.account, token, reply.letterId, await gmailMessageHeaders(token, sent.id, KEPT_HEADERS), {
        fromUs: true,
      });
      await query(
        `UPDATE letter_answers a SET kept_id = r.id FROM letter_replies r
         WHERE a.id = $1 AND r.account = $2 AND r.gmail_message_id = $3`,
        [answer.id, reply.account, sent.id],
      );
      // Kept, it deals with the reply.
      await countMailingReplies();
    },
    // Nothing went: gone, so it can be sent again.
    putBack: async () => {
      await gone();
      return { sent: false, reason: "failed" };
    },
  });
  return result.sent ? { sent: true } : result;
}
