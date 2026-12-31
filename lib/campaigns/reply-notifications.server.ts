import { staffHref } from "@/lib/staff-links";
import "server-only";
import { query } from "@/lib/server/db.server";
import { countedReplies } from "@/lib/email/notify.server";
import { defineKind, type OpenNotification } from "@/lib/notifications/records.server";
import { CAMPAIGN_LETTER_STATE } from "@/lib/letters/copy-states";
import { campaignsCopy } from "./copy";

// A campaign's letters with a politician's reply waiting for staff
// (replyToCheck in lib/letters/copy-states.ts), as a notification for each
// campaign with any, counting the letters as its Replies to check tab does,
// for the campaign's watchers. Counted
// again whenever a reply may have come or been dealt with: after each read
// of Gmail, Nothing to do and an answer set, and the sweep, which also finds those that came through Postmark.

/** A campaign's slug and title. */
async function campaignOf({ campaignSlug }: OpenNotification) {
  const [campaign] = await query<{ slug: string; title: string }>("SELECT slug, title FROM campaigns WHERE slug = $1", [
    campaignSlug,
  ]);
  return campaign;
}

const words = campaignsCopy.replyNotification;

/** A campaign's waiting replies: how many, its title, and a link to its replies to check. */
export const campaignReplies = defineKind({
  kind: "campaign-replies",
  look: campaignOf,
  words: (campaign) => ({
    title: words.title(campaign.title),
    detail: words.detail,
    action: words.action,
    href: `${staffHref.campaign(campaign.slug)}?tab=look`,
  }),
  sweep: () => countCampaignReplies(),
});

/**
 * Counts each campaign's letters with a reply waiting for staff, by the
 * state its tab counts them by (CAMPAIGN_LETTER_STATE): opening a notification
 * for one with any that has none open; updating how many for one open; and
 * ending those of campaigns with none left.
 */
export async function countCampaignReplies(): Promise<void> {
  const waiting = await query<{ campaignSlug: string; replies: number }>(
    `SELECT c.slug AS "campaignSlug", count(*)::int AS replies
     FROM letters_from_supporters s JOIN letters l ON l.id = s.id JOIN campaigns c ON c.slug = s.campaign
     WHERE (${CAMPAIGN_LETTER_STATE}) = 'look' GROUP BY c.org_id, c.slug ORDER BY c.slug`,
  );
  await countedReplies(campaignReplies, waiting);
}
