import "server-only";
import { query } from "@/lib/server/db.server";
import { staffLink } from "@/lib/email/notifications.server";
import { ended, notify, type OpenKind } from "@/lib/email/notify.server";
import { replyToCheck } from "@/lib/letters/copy-states";
import { mailingsCopy } from "./copy";

// Politicians' replies to a mailing waiting for staff (replyToCheck in
// lib/letters/copy-states.ts), as a notification for each mailing with
// any, counting them. Counted again whenever a reply may have come or been
// dealt with: after each read of Gmail, Nothing to do, an answer sent, the
// politician's answer to the ask set from the letter's page, and the sweep.

/** A mailing's waiting replies: how many, its title, and a link to its letters to look at. */
export const mailingReplies: OpenKind = {
  kind: "mailing-replies",
  async message({ mailingId, facts }, request) {
    const [{ title }] = await query<{ title: string }>("SELECT title FROM mailings WHERE id = $1", [mailingId]);
    const words = mailingsCopy.replyNotification;
    return {
      subject: words.subject(facts.replies!, title),
      text: words.body(staffLink(`/staff/mailings/${mailingId}?tab=look`, request)),
    };
  },
  sweep: (_open, request) => countMailingReplies(request),
};

/**
 * Counts each mailing's replies waiting for staff: opening a notification
 * for one with any that has none open, emailed with links to the site
 * `request` came to; updating how many for one open; and ending those of
 * mailings with none left.
 */
export async function countMailingReplies(request: Request | undefined): Promise<void> {
  const waiting = await query<{ mailingId: number; replies: number }>(
    `SELECT m.id::int AS "mailingId", count(*)::int AS replies
     FROM letter_replies r JOIN letters_from_pauseai p ON p.id = r.letter_id JOIN mailings m ON m.id = p.mailing_id
     WHERE ${replyToCheck("m.ask")} GROUP BY m.id ORDER BY m.id`,
  );
  for (const { mailingId, replies } of waiting) {
    await notify(mailingReplies, { mailing: mailingId }, { replies }, request);
  }
  const open = await query<{ mailingId: number }>(
    `SELECT mailing_id::int AS "mailingId" FROM notifications
     WHERE kind = 'mailing-replies' AND ended_at IS NULL AND mailing_id <> ALL($1::bigint[]) ORDER BY mailing_id`,
    [waiting.map((mailing) => mailing.mailingId)],
  );
  for (const { mailingId } of open) await ended("mailing-replies", { mailing: mailingId });
}
