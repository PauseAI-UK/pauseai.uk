import "server-only";
import { randomUUID } from "node:crypto";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { addSendEvent, textSendBy, type SentMessageKind, type TextSend } from "@/lib/email/sends.server";
import type { DidNotGo } from "@/lib/letters/channels.server";
import type { LetterDoc } from "@/lib/letters/format";
import type { ProviderOf } from "@/lib/providers";
import { query, transaction } from "@/lib/server/db.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { problem } from "@/lib/server/problems.server";
import { currentSite } from "@/lib/site-url.server";
import type { Topic } from "@/lib/supporters/contact-permissions";
import { newNumberLink } from "@/lib/supporters/preference-links.server";
import { SITE_ACTOR } from "./broadcasts";
import { broadcastProblems } from "./copy";
import { COPY_PROVIDERS, textsBy } from "./providers.server";
import { recordTextStop, stoppedTopics } from "./text-stops.server";
import { textFailed } from "./waiting-room.server";

// What a text provider tells us of texts, filed the same whichever it is:
// what became of a text of ours, and a text someone sent us, a stop, a
// reaction or a reply to a copy. Each provider's webhook reads what it was
// sent (as whatsapp-webhooks.server.ts reads WhatsApp's) and hands each
// here, in these shapes.

/** What a provider said of a failed text of ours: its code and words. */
export type Said = { code: number | null; title: string | null };

/**
 * What a provider reported of a text of ours, by its ID for it, to a
 * number, at a time: delivered, read, or failed, with what it said, and
 * what that failure comes to, as a send's refusal would (DidNotGo).
 */
export type TextReport = { messageId: string; number: string; at: Date } & (
  { status: "delivered" | "read" } | { status: "failed"; said: Said; refusal: DidNotGo }
);

/** What a failure of a text of ours does, by the message it sent (ON_FAILURE). */
type OnFailure = (
  provider: ProviderOf<"text">,
  send: TextSend,
  report: TextReport & { status: "failed" },
) => Promise<void>;

/**
 * What a failure of a text of ours does, by the message it sent, each
 * keeping it on the text's send. A copy's is its provider's refusal of it,
 * as its send would have said it (applyRefusal, providers.server.ts). Our
 * answer to a reply, if it's the newest, puts their reply back for staff
 * to deal with, as no one has, unless it was an opt-out. A message in the
 * waiting room shows it wasn't delivered, and the link, if it was, counts
 * as not sent (textFailed).
 */
const ON_FAILURE: Record<SentMessageKind | "none", OnFailure> = {
  copy: async (provider, send, report) => {
    const [copy] = await query<{ id: number; sending: boolean }>(
      `SELECT c.id::int AS id, m.state = 'sending' AS sending
       FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id WHERE c.id = $1`,
      [send.of!.id],
    );
    const refused = {
      id: copy.id,
      address: report.number,
      sending: copy.sending,
      at: report.at,
      ref: report.messageId,
      said: report.said,
    };
    await COPY_PROVIDERS[provider].applyRefusal(refused, report.refusal);
  },
  answer: async (_provider, send, report) => {
    await addSendEvent(send.id, "failed", report.at, report.said);
    await query(
      `UPDATE broadcast_replies r SET outcome = NULL, dealt_by = NULL, dealt_at = NULL
       FROM broadcast_answers a
       WHERE a.id = $1 AND r.id = a.reply_id AND r.outcome = 'answered' AND NOT EXISTS (
         SELECT 1 FROM broadcast_answers b WHERE b.reply_id = a.reply_id AND b.status = 'sent' AND b.sent_at > a.sent_at)`,
      [send.of!.id],
    );
  },
  "waiting-room": async (_provider, send, report) => {
    await addSendEvent(send.id, "failed", report.at, report.said);
    await textFailed(send.of!.id);
  },
  none: async (_provider, send, report) => addSendEvent(send.id, "failed", report.at, report.said),
};

/**
 * Files what `provider` reported of a text of ours, kept on its send:
 * delivered, or read, which means delivered too, and a copy's status says
 * delivered; or failed, which does what its message's kind says
 * (ON_FAILURE). Says whether the text was ours: one that isn't is left alone.
 */
export async function fileReport(provider: ProviderOf<"text">, report: TextReport): Promise<boolean> {
  const send = await textSendBy(report.messageId);
  if (!send) return false;
  if (report.status === "failed") {
    await ON_FAILURE[send.of?.kind ?? "none"](provider, send, report);
    return true;
  }
  if (send.of?.kind === "copy") {
    await query("UPDATE broadcast_messages SET status = 'delivered' WHERE id = $1 AND status = 'sent'", [send.of.id]);
  }
  if (report.status === "read") await addSendEvent(send.id, "delivered", report.at);
  await addSendEvent(send.id, report.status, report.at);
  return true;
}

/**
 * A text someone sent us: who from, the provider's ID for it, and when;
 * its words, and what kind of message it was, where it's more than words;
 * the text of ours it quotes, or reacts to, if any, by the provider's ID.
 */
export type TextIn = {
  number: string;
  messageId: string;
  at: Date;
  kept: KeptWords;
  quoted: string | undefined;
  reactionTo: string | null;
};

/**
 * What's kept of a message someone sent us: its kind, none for words alone,
 * else the provider's name for it, as WhatsApp's "image", or "voice" for a
 * voice note, each said in words of its own (kindWords,
 * whatsapp-messages.ts); and its words, a picture's caption, none if it
 * came with none.
 */
export type KeptWords = { kind: string | null; body: string | null };

/**
 * The copy a message from `number` answers: the one it quotes, or whose
 * answer it quotes; else the newest sent to the number.
 */
export async function copyAnswered(number: string, quoted: string | undefined): Promise<number | undefined> {
  const [copy] = await query<{ id: number }>(
    `SELECT id FROM (
       SELECT broadcast_message_id::int AS id, 0 AS rank, now() AS at FROM sends
       WHERE message_id = $2 AND broadcast_message_id IS NOT NULL
       UNION ALL
       SELECT r.message_id::int, 1, now()
       FROM sends s JOIN broadcast_answers a ON a.id = s.broadcast_answer_id JOIN broadcast_replies r ON r.id = a.reply_id
       WHERE s.message_id = $2
       UNION ALL
       SELECT id::int, 2, sent_at FROM broadcast_messages WHERE address = $1 AND sent_at IS NOT NULL
     ) c ORDER BY rank, at DESC LIMIT 1`,
    [number, quoted ?? ""],
  );
  return copy?.id;
}

/** Topics as a list in words: "newsletter", "newsletter and event", "newsletter, event and volunteering". */
function topicList(topics: Topic[]): string {
  const words = topics.map((topic) => emailSettingsCopy.textTopics[topic]);
  const last = words.pop()!;
  return words.length ? `${words.join(", ")} ${emailSettingsCopy.listAnd} ${last}` : last;
}

/** The answer to a reply of "stop" to `name`: what it stopped, and a link to the contact preferences page for the number. */
export function stopAnswer(name: string, topics: Topic[], link: string): string {
  return emailSettingsCopy.stopAnswer(name, topicList(topics), link);
}

/**
 * Keeps a stop that answers copy `copyId` as a reply to it, recorded as an
 * opt-out by the site (SITE_ACTOR), so its thread shows it; its ID.
 */
async function keepStop(copyId: number, text: TextIn): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, provider_message_id, body, automatic,
       outcome, dealt_by, dealt_at)
     VALUES ($1, $2, $3, '', $4, $5, false, 'opted-out', $6, $2) RETURNING id::int AS id`,
    [copyId, text.at, text.number, text.messageId, text.kept.body, SITE_ACTOR],
  );
  return id;
}

/**
 * Answers a stop, by `provider`, as it takes words of our own after a
 * message: what it stopped, and a link to the contact preferences page for
 * the number; kept as the answer to the stop's reply, if it was kept as one.
 * A failure is reported, not thrown, as the stop is kept.
 */
async function answerStop(
  provider: ProviderOf<"text">,
  number: string,
  topics: Topic[],
  replyId?: number,
): Promise<void> {
  try {
    const link = (await currentSite()).url(await newNumberLink(number)).toString();
    const words = stopAnswer((await currentOrganisation()).name, topics, link);
    // Our answer to their reply is kept before it goes, so its send is kept with it; one that didn't go is forgotten.
    const [answer] = replyId
      ? await query<{ id: number }>(
          `INSERT INTO broadcast_answers (reply_id, draft_id, sent_by, body, status) VALUES ($1, $2, $3, $4, 'sending')
           RETURNING id::int AS id`,
          [
            replyId,
            randomUUID(),
            SITE_ACTOR,
            JSON.stringify({
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: words }] }],
            } satisfies LetterDoc),
          ],
        )
      : [];
    const of = answer ? ({ kind: "answer", id: answer.id } as const) : null;
    const result = (await textsBy(provider).sendWords(number, words, "broadcast-answer", of))?.result;
    if (result?.sent) {
      if (answer)
        await query("UPDATE broadcast_answers SET status = 'sent', sent_at = now() WHERE id = $1", [answer.id]);
      return;
    }
    if (answer) await query("DELETE FROM broadcast_answers WHERE id = $1", [answer.id]);
    // Nothing went where it couldn't send now; one whose send broke off is reported by its send (textSent).
    if (result && result.why !== "may-have-gone") problem(broadcastProblems.stopNotAnswered());
  } catch (error) {
    problem(broadcastProblems.stopNotAnswered(), error);
  }
}

/**
 * A text asking to stop, given to `provider`: recorded, the first time kept
 * as a reply to the copy it answers, if any, and answered. Says whether it
 * was new.
 */
export async function fileStop(
  provider: ProviderOf<"text">,
  text: TextIn,
  copyId: number | undefined,
): Promise<boolean> {
  const recorded = await recordTextStop(provider, text.number, "reply", text.messageId, text.at, copyId);
  if (recorded) {
    const replyId = copyId ? await keepStop(copyId, text) : undefined;
    await answerStop(provider, text.number, await stoppedTopics("reply", copyId), replyId);
  }
  return recorded;
}

/**
 * A reaction taken back: theirs to that message of ours, not yet removed,
 * is from then on. Says whether there was one.
 */
export async function removeReaction(number: string, to: string | null, at: Date): Promise<boolean> {
  const removed = await query(
    `UPDATE broadcast_replies SET removed_at = $3
     WHERE kind = 'reaction' AND from_address = $1 AND reaction_to = $2 AND removed_at IS NULL RETURNING id`,
    [number, to, at],
  );
  return removed.length > 0;
}

/**
 * A text that answers copy `copyId`, kept once as a reply to it, for staff,
 * with its kind where it's more than words. A reaction is a reply as any
 * other, its emoji its words: one in place of another of theirs to the same
 * message removes that one. Says whether it was new.
 */
export function fileReply(text: TextIn, copyId: number): Promise<boolean> {
  return transaction(async (db) => {
    const added = await query(
      `INSERT INTO broadcast_replies (message_id, received_at, from_address, subject, provider_message_id, body, automatic,
         kind, reaction_to)
       VALUES ($1, $2, $3, '', $4, $5, false, $6, $7) ON CONFLICT (org_id, provider_message_id) DO NOTHING RETURNING id::int AS id`,
      [copyId, text.at, text.number, text.messageId, text.kept.body, text.kept.kind, text.reactionTo],
      db,
    );
    if (added.length === 0) return false;
    if (text.reactionTo) {
      // Their reaction to a message is one emoji: this one is in place of any before it.
      await query(
        `UPDATE broadcast_replies SET removed_at = $4
         WHERE kind = 'reaction' AND from_address = $1 AND reaction_to = $2 AND removed_at IS NULL AND id <> $3`,
        [text.number, text.reactionTo, added[0].id, text.at],
        db,
      );
    }
    await query(
      "INSERT INTO broadcast_message_events (message_id, kind, at) VALUES ($1, 'replied', $2)",
      [copyId, text.at],
      db,
    );
    return true;
  });
}
