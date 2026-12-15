import type { Metadata } from "next";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { found } from "@/lib/found";
import { siteCampaign } from "@/lib/campaigns/made-campaigns.server";
import { pageMetadata } from "@/lib/metadata";
import { config } from "@/lib/server/config.server";
import LetterPreview from "../../_components/LetterPreview";
import LetterStep from "../../_components/LetterStep";

// The letter from a campaign's form, before it's sent, for every campaign with a page on the site. Unlisted, and
// kept out of search.

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const campaign = found(await siteCampaign((await params).slug));
  return {
    ...pageMetadata({
      title: copy.preview.title,
      description: copy.preview.title,
      path: `${campaignPath(campaign)}/preview`,
    }),
    robots: { index: false, follow: false },
  };
}

export default async function Page({ params }: Params) {
  const campaign = found(await siteCampaign((await params).slug));
  return (
    <LetterStep title={copy.preview.title}>
      <LetterPreview campaign={campaign} turnstileSiteKey={config.turnstileSiteKey} />
    </LetterStep>
  );
}
