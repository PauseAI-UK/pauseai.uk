// The Email your MP campaigns the code has pages for, in priority order
// (CAMPAIGN_KINDS' `code`, lib/campaign-kinds.ts). Each one's title and ask
// are its row's. The redirect of plain /campaigns (lib/redirects.ts) takes
// the first. A file of its own, importing nothing, so next.config.ts doesn't
// import each campaign's letter and the form's words (./email-your-mp.ts).

/**
 * Each campaign's slug, which its page's address ends with
 * (app/(sites)/pauseai-uk/(site)/campaigns/<slug>/page.tsx) and its row is
 * keyed by.
 */
export const CODE_CAMPAIGNS = ["regulate-letter-pm", "support-sobel-bill", "pause-superintelligence"] as const;

/** The first campaign in priority order, where plain /campaigns goes. */
export const FIRST_CAMPAIGN_SLUG = CODE_CAMPAIGNS[0];

/** A campaign's page. */
export function campaignPath(campaign: { slug: string }): string {
  return `/campaigns/${campaign.slug}`;
}
