import "server-only";
import { query } from "@/lib/server/db.server";
import { mailingOf } from "@/lib/email/notification-lookups.server";
import { countedReplies, defineKind } from "@/lib/email/notify.server";
import { broadcastsCopy } from "./copy";

// Replies to a broadcast, by email or text, waiting for staff, as a
// notification for each broadcast with any, counting them. Counted again
// whenever a reply may have come or been dealt with: after each read of
// Gmail, each message WhatsApp sends us, staff answering, reacting to or
// dealing with one, and the sweep.

const words = broadcastsCopy.notifications.repliesWaiting;

/** A broadcast's waiting replies: how many, its title, and a link to its replies to check. */
export const broadcastReplies = defineKind({
  kind: "broadcast-replies",
  look: mailingOf,
  words: (mailing, { replies }) => ({
    title: words.title(replies!, mailing.title),
    detail: words.detail,
    action: words.action,
    href: `/staff/broadcasts/${mailing.id}?tab=look`,
  }),
  sweep: (_open, request) => countBroadcastReplies(request),
});

/**
 * Counts each broadcast's replies waiting for staff, the automatic ones
 * left out: opening a notification for one with any, emailed with links to
 * the site `request` came to; updating how many for one open; and ending
 * those of broadcasts with none left.
 */
export async function countBroadcastReplies(request: Request | undefined): Promise<void> {
  const waiting = await query<{ mailingId: number; replies: number }>(
    `SELECT c.mailing_id::int AS "mailingId", count(*)::int AS replies
     FROM broadcast_replies r JOIN broadcast_messages c ON c.id = r.message_id
     WHERE r.outcome IS NULL AND NOT r.automatic GROUP BY c.mailing_id ORDER BY c.mailing_id`,
  );
  await countedReplies(broadcastReplies, waiting, request);
}
