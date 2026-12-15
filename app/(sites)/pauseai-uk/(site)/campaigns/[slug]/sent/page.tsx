import type { Metadata } from "next";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { found } from "@/lib/found";
import { siteCampaign } from "@/lib/campaigns/made-campaigns.server";
import { pageMetadata } from "@/lib/metadata";
import { eventsOrNone } from "@/lib/server/outside-services/luma-calendar.server";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import LetterSent from "../../_components/LetterSent";
import LetterStep from "../../_components/LetterStep";
import NearbyEvents from "../../_components/NearbyEvents";

// After a campaign's letter is sent, with events near the sender, for every campaign with a page on the site.
// Unlisted, and kept out of search.

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const campaign = found(await siteCampaign((await params).slug));
  return {
    ...pageMetadata({ title: copy.sent.title, description: copy.sent.title, path: `${campaignPath(campaign)}/sent` }),
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: Params) {
  const campaign = found(await siteCampaign((await params).slug));
  const events = await eventsOrNone(PAUSEAI_UK_ORGANISATION);
  return (
    <LetterStep title={copy.sent.title} after={<NearbyEvents campaignSlug={campaign.slug} events={events} />}>
      <LetterSent campaign={campaign} />
    </LetterStep>
  );
}
