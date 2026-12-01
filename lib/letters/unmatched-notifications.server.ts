import "server-only";
import { headerText } from "@/lib/email-parsing/mime.server";
import { gmailAccess } from "@/lib/email/gmail-access.server";
import { gmailMailboxLink, gmailMessageLink } from "@/lib/email/gmail-links";
import { defineKind, notify, type OpenNotification } from "@/lib/email/notify.server";
import { query } from "@/lib/server/db.server";
import { gmailMessageHeaders, unlessGone } from "@/lib/server/outside-services/gmail.server";
import { lettersCopy } from "./copy";

// Mail in a shared mailbox that matched no politician or thread
// (unmatched_mail), as news: one notification while any is open, counting
// the messages in it, which staff dismiss once they've dealt with them in
// Gmail. Only each message's ID is kept, so the email reads its sender and
// subject from Gmail as it's sent.

const words = lettersCopy.oneOff.unmatchedAlert;

/** The most one email lists, as each is read from Gmail. */
const LISTED_AT_MOST = 100;

/**
 * The unmatched mail in the notification `n`: what was reported to it since
 * the one before it ended.
 */
const IN_IT = `reported_at > coalesce(
  (SELECT max(b.ended_at) FROM notifications b WHERE b.kind = 'unmatched-mail' AND b.id < n.id), '-infinity')`;

/** The unmatched mail in a notification, oldest first: each by its mailbox and Gmail's ID for it. */
async function mailIn({ id }: Pick<OpenNotification, "id">) {
  const mail = await query<{ account: string; id: string }>(
    `SELECT u.account, u.gmail_message_id AS id FROM notifications n, unmatched_mail u
     WHERE n.id = $1 AND ${IN_IT} ORDER BY u.found_at, u.gmail_message_id`,
    [id],
  );
  return mail.length ? mail : null;
}

/** Mail that matched nothing: what to do, a link to its mailbox, and in the email, each message's sender and subject. */
export const unmatchedMail = defineKind({
  kind: "unmatched-mail",
  look: mailIn,
  words: (mail) => ({
    title: words.title,
    detail: words.detail,
    action: words.action,
    href: gmailMailboxLink(mail[0].account),
  }),
  async emailLines(mail) {
    const lines: string[] = [];
    for (const { account, id } of mail.slice(0, LISTED_AT_MOST)) {
      const message = await gmailMessageHeaders(await gmailAccess(account), id, ["From", "Subject"]).catch(unlessGone);
      if (message) {
        lines.push(
          words.line(
            headerText(message.headers, "from"),
            headerText(message.headers, "subject"),
            gmailMessageLink(account, id),
          ),
        );
      }
    }
    const more = mail.length - LISTED_AT_MOST;
    return more > 0 ? [...lines, words.more(more)] : lines;
  },
  // News, which only Dismiss ends.
  sweep: async () => undefined,
});

/**
 * Puts the mail that matched nothing since the last read into the open
 * notification, opening one if none is, emailed with links to its messages.
 * Says how many it added.
 */
export async function reportUnmatchedMail(): Promise<number> {
  const added = await query("UPDATE unmatched_mail SET reported_at = now() WHERE reported_at IS NULL RETURNING 1");
  if (!added.length) return 0;
  const [{ messages }] = await query<{ messages: number }>(
    `SELECT count(*)::int AS messages FROM unmatched_mail
     WHERE reported_at > coalesce((SELECT max(ended_at) FROM notifications WHERE kind = 'unmatched-mail'), '-infinity')`,
  );
  await notify(unmatchedMail, { nothing: true }, { messages }, undefined);
  return added.length;
}
