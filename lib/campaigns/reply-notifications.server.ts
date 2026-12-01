import "server-only";
import { query } from "@/lib/server/db.server";
import { campaignOf } from "@/lib/email/notification-lookups.server";
import { countedReplies, defineKind } from "@/lib/email/notify.server";
import { replyToCheck } from "@/lib/letters/copy-states";
import { campaignsCopy } from "./copy";

// Politicians' replies to a campaign's letters waiting for staff
// (replyToCheck in lib/letters/copy-states.ts), as a notification for each
// campaign with any, counting them, for the campaign's watchers. Counted
// again whenever a reply may have come or been dealt with: after each read
// of Gmail, Nothing to do and an answer set on the campaign's page, and the
// sweep, which also finds those that came through Postmark.

const words = campaignsCopy.replyNotification;

/** A campaign's waiting replies: how many, its title, and a link to its replies to check. */
export const campaignReplies = defineKind({
  kind: "campaign-replies",
  look: campaignOf,
  words: (campaign) => ({
    title: words.title(campaign.title),
    detail: words.detail,
    action: words.action,
    href: `/staff/campaigns/${campaign.slug}?tab=look`,
  }),
  sweep: (_open, request) => countCampaignReplies(request),
});

/**
 * Counts each campaign's replies waiting for staff: opening a notification
 * for one with any that has none open, emailed with links to the site
 * `request` came to; updating how many for one open; and ending those of
 * campaigns with none left.
 */
export async function countCampaignReplies(request: Request | undefined): Promise<void> {
  const waiting = await query<{ campaignSlug: string; replies: number }>(
    `SELECT c.slug AS "campaignSlug", count(*)::int AS replies
     FROM letter_replies r JOIN letters_from_supporters s ON s.id = r.letter_id JOIN campaigns c ON c.slug = s.campaign
     WHERE ${replyToCheck("c.ask")} GROUP BY c.slug ORDER BY c.slug`,
  );
  await countedReplies(campaignReplies, waiting, request);
}
