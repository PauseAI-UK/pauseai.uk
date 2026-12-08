import "server-only";
import { query } from "@/lib/server/db.server";
import { mailingOf } from "@/lib/email/notification-lookups.server";
import { countedReplies, defineKind } from "@/lib/email/notify.server";
import { broadcastsCopy } from "./copy";
import { TO_LOOK_AT } from "./copy-states.server";

// A broadcast's copies with a reply, by email or text, waiting for staff,
// as a notification for each broadcast with any, counting the people as its
// Replies to check tab does. Counted again
// whenever a reply may have come or been dealt with: after each read of
// Gmail, each message WhatsApp sends us, staff answering, reacting to or
// dealing with one, and the sweep.

const words = broadcastsCopy.notifications.repliesWaiting;

/** A broadcast's waiting replies: how many, its title, and a link to its replies to check. */
export const broadcastReplies = defineKind({
  kind: "broadcast-replies",
  look: mailingOf,
  words: (mailing) => ({
    title: words.title(mailing.title),
    detail: words.detail(mailing.channel),
    action: words.action,
    href: `/staff/supporters/broadcasts/${mailing.id}?tab=look`,
  }),
  sweep: (_open, request) => countBroadcastReplies(request),
});

/**
 * Counts each broadcast's copies with a reply waiting for staff, the
 * automatic ones left out (TO_LOOK_AT, the first of a copy's states, so
 * those its tab counts): opening a notification for one with any, emailed with links to
 * the site `request` came to; updating how many for one open; and ending
 * those of broadcasts with none left.
 */
export async function countBroadcastReplies(request: Request | undefined): Promise<void> {
  const waiting = await query<{ mailingId: number; replies: number }>(
    `SELECT c.mailing_id::int AS "mailingId", count(*)::int AS replies
     FROM broadcast_messages c WHERE ${TO_LOOK_AT} GROUP BY c.mailing_id ORDER BY c.mailing_id`,
  );
  await countedReplies(broadcastReplies, waiting, request);
}
