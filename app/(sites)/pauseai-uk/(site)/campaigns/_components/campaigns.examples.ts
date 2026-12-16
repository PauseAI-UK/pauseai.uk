import { CONTROLAI_LETTER_ASK } from "@/lib/asks/asks";
import { campaignOf } from "@/lib/campaigns/email-your-mp";
import { exampleCampaignRows } from "@/lib/content/pauseai-uk/campaigns.examples";
import type { Campaign } from "@/lib/content/pauseai-uk/email-your-mp";

export { exampleCampaignRows };

/** The code's campaigns as their pages and the form take them, for the tests and the gallery: the letter to the PM, the bill, then Pause superintelligence. */
export const exampleCampaigns: [Campaign, Campaign, Campaign] = [
  campaignOf(exampleCampaignRows[0], exampleCampaignRows),
  campaignOf(exampleCampaignRows[1], exampleCampaignRows),
  campaignOf(exampleCampaignRows[2], exampleCampaignRows),
];

/** A campaign staff made, with an ask: never in the order the site moves on in. */
export const exampleMadeCampaign: Campaign = campaignOf(
  {
    slug: "stop-the-race",
    title: "Stop the race",
    ask: CONTROLAI_LETTER_ASK,
    askKind: "letter",
    kind: "staff",
    secondSendAt: null,
  },
  exampleCampaignRows,
);
