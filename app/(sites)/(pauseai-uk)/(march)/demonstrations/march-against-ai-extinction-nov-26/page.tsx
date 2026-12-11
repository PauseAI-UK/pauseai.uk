import JsonLd from "@/components/layout/JsonLd";
import { marchEventJsonLd, novemberMarch } from "@/lib/content/pauseai-uk/march";
import { getNovemberMarchGuests, getNovemberMarchSignupCount } from "@/lib/events/march.server";
import { pageMetadata } from "@/lib/metadata";
import SignupCase from "../../../../_components/SignupCase";
import SignupDemand from "../../../../_components/SignupDemand";
import SignupPhotos from "../../../../_components/SignupPhotos";
import MarchOver from "../../_components/MarchOver";
import { CASE, DEMAND, PHOTOS } from "../../_components/march-words";
import PastHero from "../../_components/PastHero";
import SignupTurnout from "../../_components/SignupTurnout";

export const metadata = pageMetadata({
  title: `${novemberMarch.name} — ${novemberMarch.dateShort}, ${novemberMarch.city}`,
  description: `PauseAI UK marched through ${novemberMarch.city} for AI safety on ${novemberMarch.dateLong}.`,
  path: novemberMarch.path,
  absoluteTitle: true,
  openGraph: { title: `${novemberMarch.name} — ${novemberMarch.dateLong}` },
  // Made by scripts/march-preview.mjs.
  images: {
    openGraph: { url: "/pauseai-uk/images/march-signup/open-graph-1200-630.jpg", width: 1200, height: 630 },
    twitter: "/pauseai-uk/images/march-signup/open-graph-1600-840.jpg",
  },
});

// The march of November 2026, as a record now it's over: the sign-up's
// page with how many registered in the end, and without the day's details
// or the form.
export default async function NovemberMarchPage() {
  const [registered, guests] = await Promise.all([getNovemberMarchSignupCount(), getNovemberMarchGuests()]);
  return (
    <main id="main">
      <JsonLd data={marchEventJsonLd(novemberMarch)} />
      <PastHero march={novemberMarch} registered={registered} guests={guests} />
      <SignupCase past {...CASE} />
      <SignupDemand {...DEMAND} />
      <SignupTurnout past />
      <SignupPhotos {...PHOTOS} />
      <MarchOver />
    </main>
  );
}
