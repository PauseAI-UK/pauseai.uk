import { connection } from "next/server";
import { found } from "@/lib/found";
import { siteCampaign } from "@/lib/campaigns/made-campaigns.server";
import { campaignMap } from "@/lib/campaigns/campaign-map.server";
import { lobbyingByConstituency } from "@/lib/conferences/pausecon-uk-2027.server";
import { config } from "@/lib/server/config.server";
import { pageMetadata } from "@/lib/metadata";
import CampaignContext from "../_components/CampaignContext";
import CampaignHero from "../_components/CampaignHero";
import CampaignMap from "../_components/CampaignMap";
import EmailYourMpSection from "../_components/EmailYourMpSection";

// Pause superintelligence: write to your MP before they're back from the Christmas holidays.
export const metadata = pageMetadata({
  title: "⁂ Pause superintelligence",
  description: "⁂ Email your MP and ask them to back a pause on superintelligence.",
  path: "/campaigns/pause-superintelligence",
});

export default async function Page() {
  // Made on each visit, as the form takes the campaign's ask and second send from its row and the map counts the
  // letters and the lobby's guests as they are, and never at build time, which runs before a deploy's migrations.
  await connection();
  const [campaign, map] = await Promise.all([
    siteCampaign("pause-superintelligence"),
    lobbyingByConstituency().then(campaignMap),
  ]);
  return (
    <main>
      <CampaignHero title="⁂ Pause superintelligence" campaignSlug="pause-superintelligence" />

      <CampaignContext>
        <p>⁂ Why we need a pause on superintelligence, and why your MP should hear it now.</p>
        <p>
          ⁂ Write to your MP before Christmas, and we&apos;ll send your letter again on the morning they&apos;re back.
        </p>
        <CampaignMap map={map} />
      </CampaignContext>

      <EmailYourMpSection
        campaign={found(campaign)}
        // Outside production, letters only go to the test MPs, so say how to find them.
        showTestMps={!config.production}
      />
    </main>
  );
}
