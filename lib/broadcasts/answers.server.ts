import "server-only";
import { sendWithCare, type CarefulSend } from "@/lib/email/send-with-care.server";
import type { UnsentMessage } from "@/lib/letters/channels.server";
import { mailbox } from "@/lib/email/mailbox";
import { answerSubject } from "@/lib/email-parsing/subjects";
import { checkDoc, docFromText, isBlank, toHtml, toText, type LetterDoc } from "@/lib/letters/format";
import { messageText } from "@/lib/letters/threads.server";
import { gmailRawMessage, type GmailMessageHeaders } from "@/lib/server/outside-services/gmail.server";
import { messageIds } from "@/lib/email-parsing/mime.server";
import { randomUUID } from "node:crypto";
import { logChange } from "@/lib/server/audit.server";
import { broadcastProblems } from "./copy";
import { now } from "@/lib/now";
import { textsBy } from "./providers.server";
import { isTextProvider, textProvider, type Provider, type ProviderOf } from "@/lib/providers";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { send } from "@/lib/email/sending.server";
import { REACTIONS } from "./broadcasts";
import type { AnswerEventKind } from "./statuses";
import type { AnswerResult } from "@/lib/mailings/answers";
import { watch } from "@/lib/notifications/watchers.server";

// Staff's answers to replies to broadcasts, written on the copy's Thread
// page (broadcast_answers). An answer to an email goes by Gmail from the
// mailbox the reply came to, as the broadcast's name, in the reply's thread
// there, naming the reply and our email (In-Reply-To, References), so it's
// in that mailbox's Sent and the person's conversation. Reading the mailbox
// skips it (gmail-reading.server.ts, isOurs), and a reply to it joins the copy's
// thread (broadcast-replies.server.ts, copyAnswered). An answer to a text goes by
// WhatsApp, as words of our own, which it takes only within a day of the
// person's message; a reply to it joins the copy's thread too
// (whatsapp-webhooks.server.ts). Sending one settles the reply, unless it was
// recorded as an opt-out; WhatsApp saying later it couldn't deliver one puts
// the reply back for staff (whatsapp-webhooks.server.ts). A staff member can
// answer in the mailbox's Gmail instead: reading the mailbox keeps that as an
// answer too (keepGmailAnswer).

/** Where an answer is: recorded before it goes, and sent once Gmail has it. */
export type AnswerStatus = "sending" | "sent";

/** An answer sent to a reply, or being sent, as its Thread page shows it. */
export type BroadcastAnswer = {
  id: number;
  replyId: number;
  sentBy: string;
  /** When it went; null while it's being sent, or if the run sending it stopped. */
  sentAt: Date | null;
  body: LetterDoc;
  /** What sent it calls it, once it went: WhatsApp's message ID, or Gmail's. */
  providerId: string | null;
  /** Written in the mailbox's Gmail rather than on the site, so sent by the mailbox, as far as we know. */
  fromGmail: boolean;
  /** What WhatsApp said became of one to a text (delivered, read, failed), newest first; none for an email. */
  events: AnswerEvent[];
};

/** Something WhatsApp said became of our answer, with its why for a failure. */
export type AnswerEvent = { at: Date; kind: AnswerEventKind; details: Record<string, unknown> };

/** An emoji staff put on a reply to a text, as its Thread page shows it, with what WhatsApp said became of it. */
export type BroadcastReaction = {
  id: number;
  replyId: number;
  emoji: string;
  sentBy: string;
  sentAt: Date;
  /** When we took it away, or put another in its place; null while it stands. */
  removedAt: Date | null;
  /** What WhatsApp said became of it: only ever failed, as it tells nothing else of a reaction. */
  events: AnswerEvent[];
};

/** Each of `rows` with what WhatsApp said became of it, newest first. */
async function withEvents<T extends { id: number }>(rows: T[]): Promise<(T & { events: AnswerEvent[] })[]> {
  const events = await query<AnswerEvent & { answerId: number }>(
    `SELECT s.broadcast_answer_id::int AS "answerId", e.at, e.kind, e.details
     FROM send_events e JOIN sends s ON s.id = e.send_id
     WHERE s.broadcast_answer_id = ANY($1::bigint[]) ORDER BY e.at DESC, e.id DESC`,
    [rows.map((row) => row.id)],
  );
  return rows.map((row) => ({
    ...row,
    events: events
      .filter((event) => event.answerId === row.id)
      .map((event) => ({ at: event.at, kind: event.kind, details: event.details })),
  }));
}

/** The answers in words to a copy's replies, oldest first. */
export async function answersTo(copyId: number): Promise<BroadcastAnswer[]> {
  const rows = await query<Omit<BroadcastAnswer, "body" | "events"> & { body: unknown }>(
    `SELECT a.id::int AS id, a.reply_id::int AS "replyId", a.sent_by AS "sentBy", a.sent_at AS "sentAt", a.body,
       coalesce(
         (SELECT s.message_id FROM sends s WHERE s.broadcast_answer_id = a.id AND s.outcome = 'sent'),
         a.gmail_message_id
       ) AS "providerId", a.from_gmail AS "fromGmail"
     FROM broadcast_answers a JOIN broadcast_replies r ON r.id = a.reply_id
     WHERE r.message_id = $1 AND a.emoji IS NULL ORDER BY a.created_at, a.id`,
    [copyId],
  );
  return withEvents(rows.map((row) => ({ ...row, body: checkDoc(row.body)! })));
}

/** The emoji staff put on a copy's replies, oldest first. */
export async function reactionsTo(copyId: number): Promise<BroadcastReaction[]> {
  return withEvents(
    await query<Omit<BroadcastReaction, "events">>(
      `SELECT a.id::int AS id, a.reply_id::int AS "replyId", a.emoji, a.sent_by AS "sentBy", a.sent_at AS "sentAt",
         a.removed_at AS "removedAt"
       FROM broadcast_answers a JOIN broadcast_replies r ON r.id = a.reply_id
       WHERE r.message_id = $1 AND a.emoji IS NOT NULL ORDER BY a.created_at, a.id`,
      [copyId],
    ),
  );
}

/**
 * Sends staff member `by`'s answer, `body`, to reply `replyId`, once for
 * each `draftId`: a second press of Send finds it sent, or sending. One that
 * fails is forgotten, so it can be sent again. One whose send broke off
 * with no answer may have gone, so it's left sending and said to be sent,
 * never sent again, and the reply still waits. Sent, it settles the reply
 * as answered, unless it's an opt-out.
 */
/** A reply to answer, as kept: for an email, the Gmail thread it's in; for a text, when it came; and its copy's provider. */
type Answering = {
  provider: Provider;
  broadcastId: number;
  account: string | null;
  to: string;
  subject: string;
  threadId: string | null;
  rfcMessageId: string | null;
  copyMessageId: string | null;
  fromName: string | null;
  toName: string | null;
  receivedAt: Date;
};

/** An answer that went: what sent it calls it, Gmail or WhatsApp, and the Message-ID an email went with. */
type AnswerWent = { gmailId: string | null; rfcMessageId?: string | null };

/** What became of an answer's send: its IDs, if it went; or what a message that didn't go came to. */
type AnswerSend = ({ sent: true } & AnswerWent) | ({ sent: false } & UnsentMessage);

/**
 * Sends an answer to a reply to an email by Gmail, from the mailbox it came
 * to, as the broadcast's name, in the reply's thread there, naming the reply
 * and our email.
 */
async function emailAnswer(reply: Answering, doc: LetterDoc): Promise<AnswerSend> {
  // Our email, then the reply, as a mail app writes References; it answers the last.
  const thread = [reply.copyMessageId, reply.rfcMessageId]
    .filter((id): id is string => Boolean(id))
    .map((id) => `<${id}>`);
  const result = await send(
    {
      From: mailbox(reply.fromName, reply.account!),
      // Their name, as the copy to them had it, when it's from the address the copy went to.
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
    "broadcast-answer",
    null,
    { backend: { name: "gmail", account: reply.account! }, threadId: reply.threadId! },
  );
  return result.sent ? { sent: true, gmailId: result.id, rfcMessageId: result.messageId } : result;
}

/**
 * Sends answer `answerId` to a reply to a text by its copy's provider, as
 * words of our own; undefined where it can't send now.
 */
async function textAnswer(
  provider: ProviderOf<"text">,
  reply: Answering,
  doc: LetterDoc,
  answerId: number,
): Promise<AnswerSend | undefined> {
  const of = { kind: "answer", id: answerId } as const;
  const result = (await textsBy(provider).sendWords(reply.to, toText(doc), "broadcast-answer", of))?.result;
  return result?.sent ? { sent: true, gmailId: null } : result;
}

/**
 * Settles, as `outcome`, the replies to the same copy before reply `replyId`
 * (in the thread's order, by when they came, then ID) still waiting for
 * staff, but the automatic ones: staff deal with a thread at its end, their
 * latest reply, which deals with what they said before it.
 */
export async function settleEarlier(
  replyId: number,
  outcome: "answered" | "nothing" | "opted-out",
  by: string,
  db: Queryable,
): Promise<void> {
  await query(
    `UPDATE broadcast_replies e SET outcome = $2, dealt_by = $3, dealt_at = now()
     FROM broadcast_replies r
     WHERE r.id = $1 AND e.message_id = r.message_id AND (e.received_at, e.id) < (r.received_at, r.id)
       AND e.outcome IS NULL AND NOT e.automatic`,
    [replyId, outcome, by.toLowerCase()],
    db,
  );
}

/**
 * Keeps, once, an answer a staff member wrote in mailbox `account`'s Gmail,
 * `message`, in the thread of copy `copyId`: its words without the mail it
 * quotes, sent by the mailbox, as an answer to the person's latest reply
 * before it. It settles that reply and those before it as answered, as an
 * answer from the site does, but one recorded already; a reply after it
 * waits. Says whether it kept it: not if it was kept already, or if nothing
 * of theirs came before it.
 */
export async function keepGmailAnswer(
  account: string,
  token: string,
  copyId: number,
  message: GmailMessageHeaders,
): Promise<boolean> {
  const at = new Date(Number(message.internalDate));
  const by = account.toLowerCase();
  const [reply] = await query<{ id: number }>(
    `SELECT id::int AS id FROM broadcast_replies WHERE message_id = $1 AND NOT automatic AND received_at <= $2
     ORDER BY received_at DESC, id DESC LIMIT 1`,
    [copyId, at],
  );
  if (!reply) return false;
  const [kept] = await query("SELECT 1 FROM broadcast_answers WHERE gmail_message_id = $1", [message.id]);
  if (kept) return false;
  const doc = docFromText(messageText(await gmailRawMessage(token, message.id)) ?? "");
  return transaction(async (db) => {
    const [answer] = await query<{ id: number }>(
      `INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status, created_at, sent_at, gmail_message_id,
         rfc_message_id, from_gmail)
       VALUES ($1, $2, $3, $4, 'sent', $5, $5, $6, $7, true) RETURNING id::int AS id`,
      [
        reply.id,
        randomUUID(),
        by,
        JSON.stringify(doc),
        at,
        message.id,
        messageIds(message.headers.get("message-id"))[0] ?? null,
      ],
      db,
    );
    await query(
      `UPDATE broadcast_replies SET outcome = 'answered', dealt_by = $2, dealt_at = now()
       WHERE id = $1 AND outcome IS NULL`,
      [reply.id, by],
      db,
    );
    await settleEarlier(reply.id, "answered", by, db);
    await logChange(by, "answer reply", { replyId: reply.id, answerId: answer.id }, db);
    return true;
  });
}

/** Whether `provider` still takes an answer to a text of theirs that came at `receivedAt` (answerHours). */
export function inWindow(provider: ProviderOf<"text">, receivedAt: Date): boolean {
  const hours = textProvider(provider).answerHours;
  return hours === null || now().getTime() - receivedAt.getTime() < hours * 60 * 60 * 1000;
}

/** Whether `provider` still delivers an emoji on a text of theirs that came at `receivedAt` (reactionDays). */
export function inReactionWindow(provider: ProviderOf<"text">, receivedAt: Date): boolean {
  const days = textProvider(provider).reactionDays;
  return days !== null && now().getTime() - receivedAt.getTime() < days * 24 * 60 * 60 * 1000;
}

/** What became of an emoji put on a reply: sent; or not, as the reply's gone or can't take one, or its provider failed. */
export type ReactionResult = { sent: true } | { sent: false; reason: "gone" | "failed" };

/**
 * Puts staff member `by`'s `emoji`, one of REACTIONS, on reply `replyId`, a
 * person's text to us, in place of any we put there before; an empty one
 * takes ours away. Only on words or more of theirs, not a reaction, by a
 * provider that takes emoji, while it does (inReactionWindow). Sent, an emoji settles the reply and those
 * before it as answered, as an answer does, unless it was an opt-out; taking
 * it away leaves the reply as it is.
 */
export async function reactToReply(replyId: number, emoji: string, by: string): Promise<ReactionResult> {
  if (emoji !== "" && !(REACTIONS as readonly string[]).includes(emoji)) return { sent: false, reason: "gone" };
  const [reply] = await query<{ to: string; providerId: string; receivedAt: Date; provider: Provider }>(
    `SELECT r.from_address AS to, r.provider_message_id AS "providerId", r.received_at AS "receivedAt", m.provider
     FROM broadcast_replies r JOIN broadcast_messages c ON c.id = r.message_id JOIN mailings m ON m.id = c.mailing_id
     WHERE r.id = $1 AND r.provider_message_id IS NOT NULL AND r.kind IS DISTINCT FROM 'reaction' AND NOT r.automatic`,
    [replyId],
  );
  if (!reply || !isTextProvider(reply.provider) || !inReactionWindow(reply.provider, reply.receivedAt)) {
    return { sent: false, reason: "gone" };
  }
  // A provider that takes emoji has its own react (inReactionWindow is false for one that doesn't).
  const react = textsBy(reply.provider).react!;
  // An emoji is kept before it goes, so its send is kept with it; one that didn't go is forgotten.
  const [made] = emoji
    ? await query<{ id: number }>(
        `INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, emoji, status) VALUES ($1, $2, $3, $4, 'sending')
         RETURNING id::int AS id`,
        [replyId, randomUUID(), by.toLowerCase(), emoji],
      )
    : [];
  const result = await react(reply.to, reply.providerId, emoji, made ? { kind: "answer", id: made.id } : null);
  if (!result?.sent) {
    if (made) await query("DELETE FROM broadcast_answers WHERE id = $1", [made.id]);
    return { sent: false, reason: "failed" };
  }
  await transaction(async (db) => {
    await query(
      `UPDATE broadcast_answers SET removed_at = now()
       WHERE reply_id = $1 AND emoji IS NOT NULL AND removed_at IS NULL AND id IS DISTINCT FROM $2`,
      [replyId, made?.id ?? null],
      db,
    );
    if (made) {
      await query("UPDATE broadcast_answers SET status = 'sent', sent_at = now() WHERE id = $1", [made.id], db);
      await query(
        `UPDATE broadcast_replies SET outcome = 'answered', dealt_by = $2, dealt_at = now()
         WHERE id = $1 AND outcome IS DISTINCT FROM 'opted-out'`,
        [replyId, by.toLowerCase()],
        db,
      );
      await settleEarlier(replyId, "answered", by, db);
    }
    await logChange(by, "react to reply", { replyId, emoji }, db);
  });
  return { sent: true };
}

export async function answerReply(replyId: number, draftId: string, body: unknown, by: string): Promise<AnswerResult> {
  const doc = checkDoc(body);
  if (!doc || isBlank(doc)) return { sent: false, reason: "blank" };
  const [reply] = await query<Answering>(
    `SELECT m.id::int AS "broadcastId", m.provider, r.account, r.from_address AS to, r.subject, r.gmail_thread_id AS "threadId",
       r.rfc_message_id AS "rfcMessageId", c.rfc_message_id AS "copyMessageId", m.from_name AS "fromName",
       CASE WHEN c.address = r.from_address THEN c.merge_values ->> 'name' END AS "toName",
       r.received_at AS "receivedAt"
     FROM broadcast_replies r JOIN broadcast_messages c ON c.id = r.message_id JOIN mailings m ON m.id = c.mailing_id
     WHERE r.id = $1 AND NOT r.automatic`,
    [replyId],
  );
  if (!reply) return { sent: false, reason: "gone" };
  const texted = isTextProvider(reply.provider) ? reply.provider : null;
  if (texted && !inWindow(texted, reply.receivedAt)) return { sent: false, reason: "window" };
  const [answer] = await query<{ id: number }>(
    `INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status) VALUES ($1, $2, $3, $4, 'sending')
     ON CONFLICT (org_id, draft_id) DO NOTHING RETURNING id::int AS id`,
    [replyId, draftId, by.toLowerCase(), JSON.stringify(doc)],
  );
  if (!answer) return { sent: true };
  const gone = () => query("DELETE FROM broadcast_answers WHERE id = $1", [answer.id]);
  const result = await sendWithCare<AnswerWent, AnswerResult>({
    problems: {
      notSentYet: broadcastProblems.answerNotSentYet({ reply: replyId }),
      sentUnrecorded: broadcastProblems.answerSentUnrecorded({ reply: replyId }),
      mayHaveGone: broadcastProblems.answerMayHaveGone({ reply: replyId }),
    },
    send: async (): Promise<CarefulSend<AnswerWent, AnswerResult>> => {
      const sent = texted ? await textAnswer(texted, reply, doc, answer.id) : await emailAnswer(reply, doc);
      if (sent?.sent) return { went: sent };
      switch (sent?.why) {
        // Nothing went: gone, so it can be sent again.
        case "blocked":
          await gone();
          return { unsent: { sent: false, reason: "blocked" } };
        // Nothing sends texts here, or what sends it wouldn't take it, for whatever reason.
        case undefined:
        case "refused":
        case "later":
        case "unreachable":
        case "stopped":
        case "held":
          await gone();
          return { unsent: { sent: false, reason: "failed" } };
        // It may have gone, so it's left sending, as its page says, as one that went and couldn't be marked sent
        // is: the reply still waits, and a second press of Send sends nothing.
        case "may-have-gone":
          return { mayHaveGone: { sent: true } };
      }
    },
    // It went: one that can't be marked sent is left sending, as its page says, never sent twice.
    record: ({ gmailId, rfcMessageId }) =>
      transaction(async (db) => {
        await query(
          `UPDATE broadcast_answers SET status = 'sent', sent_at = now(), gmail_message_id = $2, rfc_message_id = $3
           WHERE id = $1`,
          [answer.id, gmailId, rfcMessageId],
          db,
        );
        await query(
          `UPDATE broadcast_replies SET outcome = 'answered', dealt_by = $2, dealt_at = now()
           WHERE id = $1 AND outcome IS DISTINCT FROM 'opted-out'`,
          [replyId, by.toLowerCase()],
          db,
        );
        await settleEarlier(replyId, "answered", by, db);
        await logChange(by, "answer reply", { replyId, answerId: answer.id }, db);
        await watch({ mailing: reply.broadcastId }, by, "answered", db);
      }),
    // Nothing went: gone, so it can be sent again.
    putBack: async () => {
      await gone();
      return { sent: false, reason: "failed" };
    },
  });
  return result.sent ? { sent: true } : result;
}
