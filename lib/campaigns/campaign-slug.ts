import { CAMPAIGN_NAMES } from "@/lib/content/pauseai-uk/campaigns";
import { isSlug } from "@/lib/slugs";

// The slug of a campaign staff make, which they type, from the one its
// title suggests: what its page's address ends with, and its letters are
// kept by.

/**
 * The other pages in the code beside a campaign's, on the site under
 * /campaigns/ and on the staff site under /staff/supporters/campaigns/
 * (app/(sites)/(pauseai-uk)/(site)/campaigns/pages.test.ts).
 */
export const OTHER_CAMPAIGN_PAGES = ["briefings", "dear-sir-demis-2025", "letters", "new"];

/** The names a page in the code has, which a campaign staff make never takes. */
export const CODE_PAGES: readonly string[] = [
  ...CAMPAIGN_NAMES.map((campaign) => campaign.slug),
  ...OTHER_CAMPAIGN_PAGES,
];

/** Whether `slug` can be a new campaign's: a slug (isSlug), and no page's in the code. */
export function isCampaignSlug(slug: string): boolean {
  return isSlug(slug) && !CODE_PAGES.includes(slug);
}
