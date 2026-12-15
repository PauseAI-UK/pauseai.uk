import { codeCampaign } from "@/lib/campaigns/email-your-mp";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { pageMetadata } from "@/lib/metadata";
import { getEvents } from "@/lib/server/outside-services/luma-calendar.server";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import LetterSent from "../../_components/LetterSent";
import LetterStep from "../../_components/LetterStep";
import NearbyEvents from "../../_components/NearbyEvents";

const campaign = codeCampaign("regulate-letter-pm");

// After this campaign's letter is sent, with events near the sender. Unlisted, and kept out of search.
export const metadata = {
  ...pageMetadata({
    title: copy.sent.title,
    description: copy.sent.title,
    path: "/campaigns/regulate-letter-pm/sent",
  }),
  robots: { index: false, follow: false },
};

export default async function Page() {
  const events = (await getEvents(PAUSEAI_UK_ORGANISATION)) ?? [];
  return (
    <LetterStep title={copy.sent.title} after={<NearbyEvents campaignSlug="regulate-letter-pm" events={events} />}>
      <LetterSent campaign={campaign} />
    </LetterStep>
  );
}
