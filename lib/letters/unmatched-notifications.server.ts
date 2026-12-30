import "server-only";
import { fromAddress, headerText } from "@/lib/email-parsing/mime.server";
import { gmailAccess } from "@/lib/email/gmail-access.server";
import { notify } from "@/lib/email/notify.server";
import { defineKind, type OpenNotification } from "@/lib/notifications/records.server";
import { query } from "@/lib/server/db.server";
import { orFallback } from "@/lib/server/outside-services/fallback.server";
import { gmailMessageHeaders, unlessGone } from "@/lib/server/outside-services/gmail.server";
import { outsideId } from "@/lib/problems";
import { letterProblems, lettersCopy } from "./copy";

// Mail in a shared mailbox that matched no politician or thread
// (unmatched_mail), as news: one notification while any is open, counting
// the messages in it, which staff dismiss once they've dealt with them in
// Gmail. Each message's sender and subject are kept while it's in an open
// notification, for its strip and email to list, and cleared once it ends.

const words = lettersCopy.oneOff.unmatchedAlert;

/** The most a strip or email lists. */
const LISTED_AT_MOST = 100;

/** Mail in no notification that has ended: not yet reported, or in the open one. */
const NOT_ENDED = `reported_at IS NULL OR reported_at > coalesce(
  (SELECT max(ended_at) FROM notifications WHERE kind = 'unmatched-mail'), '-infinity')`;

/**
 * The unmatched mail in the notification `n`: what was reported to it since
 * the one before it ended.
 */
const IN_IT = `reported_at > coalesce(
  (SELECT max(b.ended_at) FROM notifications b WHERE b.kind = 'unmatched-mail' AND b.id < n.id), '-infinity')`;

/** A message, with its sender and subject, which are kept and cleared together. */
type Mail = { account: string; id: string; sender: string | null; subject: string | null };

/** The unmatched mail in a notification, oldest first: each by its mailbox and Gmail's ID for it, with its sender and subject. */
async function mailIn({ id }: Pick<OpenNotification, "id">) {
  const mail = await query<Mail>(
    `SELECT u.account, u.gmail_message_id AS id, u.sender, u.subject FROM notifications n, unmatched_mail u
     WHERE n.id = $1 AND ${IN_IT} ORDER BY u.found_at, u.gmail_message_id`,
    [id],
  );
  return mail.length ? mail : null;
}

/**
 * Reads from Gmail the sender and subject of the mail not in an ended
 * notification that has neither, as mail noted before they were kept. Mail
 * gone from Gmail keeps neither, and isn't listed; mail Gmail won't give, as
 * when the mailbox is disconnected, is reported and tried again next time.
 */
async function fillFromGmail(): Promise<void> {
  const missing = await query<{ account: string; id: string }>(
    `SELECT account, gmail_message_id AS id FROM unmatched_mail WHERE sender IS NULL AND (${NOT_ENDED})`,
  );
  for (const { account, id } of missing) {
    const message = await orFallback(letterProblems.unreadable({ message: outsideId(id) }), undefined, async () =>
      gmailMessageHeaders(await gmailAccess(account), id, ["From", "Subject"]).catch(unlessGone),
    );
    if (message) {
      await query("UPDATE unmatched_mail SET sender = $3, subject = $4 WHERE account = $1 AND gmail_message_id = $2", [
        account,
        id,
        fromAddress(message.headers.get("from")).address,
        headerText(message.headers, "subject"),
      ]);
    }
  }
}

/** Mail that matched nothing: what to do, and each message by sender and subject, with its link in Gmail. */
export const unmatchedMail = defineKind({
  kind: "unmatched-mail",
  look: mailIn,
  words: (mail) => {
    const listed = mail.filter((m) => m.sender !== null);
    const more = listed.length - LISTED_AT_MOST;
    return {
      title: words.title,
      detail: words.detail,
      messages: listed.slice(0, LISTED_AT_MOST).map((m) => ({
        words: words.line(m.sender!, m.subject!),
        account: m.account,
        gmailMessageId: m.id,
      })),
      ...(more > 0 && { more: words.more(more) }),
    };
  },
  /** News, which only Dismiss ends: clears the sender and subject of the mail in those dismissed, and fills in those of the rest. */
  async sweep() {
    await query(
      `UPDATE unmatched_mail SET sender = NULL, subject = NULL
       WHERE (sender IS NOT NULL OR subject IS NOT NULL) AND NOT (${NOT_ENDED})`,
    );
    await fillFromGmail();
  },
});

/**
 * Puts the mail that matched nothing since the last read into the open
 * notification, opening one if none is, emailed with links to its messages.
 * Says how many it added.
 */
export async function reportUnmatchedMail(): Promise<number> {
  const added = await query("UPDATE unmatched_mail SET reported_at = now() WHERE reported_at IS NULL RETURNING 1");
  if (!added.length) return 0;
  await fillFromGmail();
  const [{ messages }] = await query<{ messages: number }>(
    `SELECT count(*)::int AS messages FROM unmatched_mail
     WHERE reported_at > coalesce((SELECT max(ended_at) FROM notifications WHERE kind = 'unmatched-mail'), '-infinity')`,
  );
  await notify(unmatchedMail, { nothing: true }, { messages });
  return added.length;
}
