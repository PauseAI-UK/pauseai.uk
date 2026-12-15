import JsonLd from "@/components/layout/JsonLd";
import { march, marchEventJsonLd } from "@/lib/content/pauseai-uk/march";
import { pageMetadata } from "@/lib/metadata";
import { marchGuests, marchSignupCount } from "@/lib/events/march.server";
import SignupCase from "../../../../_components/SignupCase";
import SignupDay from "../../../../_components/SignupDay";
import SignupDemand from "../../../../_components/SignupDemand";
import MarchSignups from "../../../../_components/MarchSignups";
import SignupHero from "../../../../_components/SignupHero";
import SignupPhotos from "../../../../_components/SignupPhotos";
import SignupRegister from "../../../../_components/SignupRegister";
import { CASE, DAY, DEMAND, HERO, PHOTOS, REGISTER } from "../../_components/march-words";
import SignupFlow from "../../_components/SignupFlow";
import SignupTurnout from "../../_components/SignupTurnout";

export const metadata = pageMetadata({
  title: `${march.name} — ${march.dateShort}, ${march.city}`,
  description: `Join the biggest ever demonstration for AI safety. ${march.dateLong}, ${march.city} — organised by PauseAI UK.`,
  path: march.path,
  absoluteTitle: true,
  openGraph: { title: `${march.name} — ${march.dateLong}` },
  // Made by scripts/march-preview.mjs.
  images: {
    openGraph: { url: "/pauseai-uk/images/march-signup/apr-27/open-graph-1200-630.jpg", width: 1200, height: 630 },
    twitter: "/pauseai-uk/images/march-signup/apr-27/open-graph-1600-840.jpg",
  },
});

export default async function MarchSignupPage() {
  const [signups, guests] = await Promise.all([marchSignupCount("uk-2027-04"), marchGuests("uk-2027-04")]);
  return (
    <main id="main">
      <JsonLd data={marchEventJsonLd(march)} />
      <MarchSignups signups={signups}>
        <SignupHero march={march} guests={guests} {...HERO} />
        <SignupCase {...CASE} />
        <SignupDemand {...DEMAND} />
        <SignupTurnout />
        <SignupPhotos {...PHOTOS} />
        <SignupDay march={march} {...DAY} />
        <SignupRegister form={<SignupFlow />} {...REGISTER} />
      </MarchSignups>
    </main>
  );
}
