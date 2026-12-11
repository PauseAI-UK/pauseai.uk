// The Email your MP campaigns' names, in priority order. The staff pages
// list and filter by them, and the redirect of plain /campaigns
// (lib/redirects.ts) takes the first. A file of their own, importing only the asks'
// names, so neither imports each campaign's letter and the form's words
// (./email-your-mp.ts).

// Relative, as next.config.ts imports this file and its loader resolves only its own "@/" imports.
import { FRONTIER_AI_LETTER_ASK } from "../../asks/asks";

/**
 * Each campaign's slug, which its page's address ends with
 * (app/(sites)/pauseai-uk/(site)/campaigns/<slug>/page.tsx), its name in the staff interface,
 * and what it asks the MP to do, whose answer we record (lib/asks/asks.ts),
 * if anything.
 */
export const CAMPAIGN_NAMES = [
  { slug: "regulate-letter-pm", title: "Regulate AI developers now", ask: FRONTIER_AI_LETTER_ASK },
  { slug: "support-sobel-bill", title: "Support the Artificial Superintelligence Bill" },
] as const;

/** The first campaign in priority order, where plain /campaigns goes. */
export const FIRST_CAMPAIGN_SLUG = CAMPAIGN_NAMES[0].slug;

/** The campaign whose slug this is, by its name, if there is one. */
export function campaignNamed(slug: string): (typeof CAMPAIGN_NAMES)[number] | undefined {
  return CAMPAIGN_NAMES.find((campaign) => campaign.slug === slug);
}

/** The first campaign, in priority order, that makes this ask. */
export function campaignForAsk(ask: string): (typeof CAMPAIGN_NAMES)[number] | undefined {
  return CAMPAIGN_NAMES.find((campaign) => "ask" in campaign && campaign.ask === ask);
}

/** A campaign's page. */
export function campaignPath(campaign: { slug: string }): string {
  return `/campaigns/${campaign.slug}`;
}
