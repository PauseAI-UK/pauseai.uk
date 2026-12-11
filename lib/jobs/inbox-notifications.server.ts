import "server-only";
import type { GmailRead, GmailReadResult, NotUnderstoodReason } from "@/lib/import-run-types";
import { query } from "@/lib/server/db.server";
import { defineKind, ended, notify, type NotificationMessage } from "@/lib/email/notify.server";
import { gmailAccess } from "@/lib/email/gmail-access.server";
import { lettersInbox } from "@/lib/letters/letters-inbox.server";
import { readLettersInbox } from "@/lib/letters/letters-inbox-reading.server";
import { lettersCopy } from "@/lib/letters/copy";
import { handleDeliveryProblem } from "@/lib/oversight/delivery-problems.server";

// Mail in the letters inbox a read of Gmail couldn't account for, as news:
// one notification while any is open, about the job that reads Gmail,
// which staff dismiss once they've dealt with the mail by hand, or which
// ends once each has been read again and relayed.

const JOB = "read-gmail";

const words = lettersCopy.lettersInbox.alert;

/**
 * The newest read's messages it couldn't account for, but those relayed
 * since, as a read again relays them: each one's sender, subject and why,
 * and where it is in Gmail. None for none.
 */
async function messages(): Promise<NotificationMessage[]> {
  const [run] = await query<{ result: GmailReadResult }>(
    `SELECT result FROM import_runs WHERE job = $1 AND status <> 'failed'
       AND EXISTS (SELECT 1 FROM jsonb_array_elements(result->'accounts') a WHERE jsonb_array_length(a->'notUnderstood') > 0)
     ORDER BY at DESC, id DESC LIMIT 1`,
    [JOB],
  );
  const relayed = new Set(
    (
      await query<{ id: string }>(
        `SELECT r.account || ' ' || r.gmail_message_id AS id FROM letter_replies r
         WHERE r.gmail_message_id = ANY($1::text[]) AND EXISTS (SELECT 1 FROM letter_relays l WHERE l.reply_id = r.id)`,
        [(run?.result.accounts ?? []).flatMap((account) => (account.notUnderstood ?? []).map((m) => m.gmailMessageId))],
      )
    ).map((row) => row.id),
  );
  return (run?.result.accounts ?? []).flatMap((account) =>
    (account.notUnderstood ?? [])
      .filter((m) => !relayed.has(`${account.account} ${m.gmailMessageId}`))
      .map((m) => ({
        words: words.line({ from: m.from, subject: m.subject, why: lettersCopy.lettersInbox.reasons[m.reason] }),
        account: account.account,
        gmailMessageId: m.gmailMessageId,
        readAgain: true,
      })),
  );
}

/** Mail in the letters inbox not understood: each message, with a link to it in Gmail and Read again. */
export const lettersNotUnderstood = defineKind({
  kind: "letters-not-understood",
  look: async () => {
    const found = await messages();
    return found.length > 0 ? found : null;
  },
  words: (found) => ({ title: words.title(lettersInbox()!), detail: words.detail, messages: found }),
  // News, which only Dismiss ends, or reading each again.
  sweep: async () => undefined,
});

/**
 * Opens the notification of mail not understood, after a read that found
 * some, counting the messages the newest read found, or, while it's open,
 * updates how many; linking to the site `request` came to.
 */
export async function notifyNotUnderstood(request: Request | undefined): Promise<void> {
  await notify(lettersNotUnderstood, { job: JOB }, { messages: (await messages()).length }, request);
}

/**
 * What reading an email of the letters inbox again made of it: relayed;
 * filed as noted or spam; still not understood, and why; or not one the
 * notification lists, as it's been relayed or dismissed since.
 */
export type ReadAgain = "relayed" | "noted" | "spam" | "gone" | NotUnderstoodReason;

/**
 * Reads email `gmailMessageId` of the letters inbox again, as the job reads
 * a new one (readLettersInbox), for one the notification lists: after
 * staff add its sender's address to a politician, say, so it's relayed.
 * Then the notification counts those left, or ends once none are.
 */
export async function readAgain(gmailMessageId: string): Promise<ReadAgain> {
  const [open] = await query("SELECT 1 FROM notifications WHERE kind = $1 AND ended_at IS NULL", [
    lettersNotUnderstood.kind,
  ]);
  const listed = (await messages()).find((m) => m.gmailMessageId === gmailMessageId);
  if (!open || !listed) return "gone";
  const before: GmailRead = { account: listed.account, replies: 0, autoReplies: 0, bounces: 0 };
  const read = await readLettersInbox(
    listed.account,
    await gmailAccess(listed.account),
    [gmailMessageId],
    before,
    (problem) => handleDeliveryProblem(problem),
  );
  const left = (await messages()).length;
  if (left > 0) await notify(lettersNotUnderstood, { job: JOB }, { messages: left }, undefined);
  else await ended(lettersNotUnderstood.kind, { job: JOB });
  if (read.relayed) return "relayed";
  if (read.notUnderstood?.length) return read.notUnderstood[0].reason;
  return read.spam ? "spam" : "noted";
}
