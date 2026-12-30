import JsonLd from "@/components/layout/JsonLd";
import type { Metadata } from "next";
import { marchEventJsonLd } from "@/lib/content/pauseai-uk/march";
import { pageMetadata } from "@/lib/metadata";
import {
  freezeMarchesNow,
  freezeSignupCount,
  freezeSignupCounts,
  marchGuests,
  marchNow,
} from "@/lib/events/march.server";
import { config } from "@/lib/server/config.server";
import { cityCountries } from "@/lib/supporters/cities.server";
import FreezeChoice from "../../../../_components/FreezeChoice";
import SignupCase from "../../../../_components/SignupCase";
import SignupDay from "../../../../_components/SignupDay";
import SignupDemand from "../../../../_components/SignupDemand";
import MarchSignups from "../../../../_components/MarchSignups";
import SignupHero from "../../../../_components/SignupHero";
import SignupPhotos from "../../../../_components/SignupPhotos";
import SignupRegister from "../../../../_components/SignupRegister";
import SignupWhere from "../../../../_components/SignupWhere";
import { CASE, DAY, DEMAND, HERO, PHOTOS, REGISTER } from "../../_components/march-words";
import SignupFlow from "../../_components/SignupFlow";
import SignupTurnout from "../../_components/SignupTurnout";

// Its title and description say what the march is called and when it is as
// it stands, by its Luma event (marchNow()). Its preview pictures have the
// name and date written in them.
export async function generateMetadata(): Promise<Metadata> {
  const march = await marchNow("uk-2027-04");
  return pageMetadata({
    title: `${march.name} — ${march.dateShort}, ${march.city}`,
    description: `Join the biggest ever demonstration for AI safety. ${march.dateLong}, ${march.city} — organised by PauseAI UK.`,
    path: march.path,
    absoluteTitle: true,
    openGraph: { title: `${march.name} — ${march.dateLong}` },
    // Made by scripts/march-preview.mjs.
    images: {
      openGraph: { url: "/pauseai-uk/images/march-signup/mar-27/open-graph-1200-630.jpg", width: 1200, height: 630 },
      twitter: "/pauseai-uk/images/march-signup/mar-27/open-graph-1600-840.jpg",
    },
  });
}

// The next march's sign-up, with the march called what its Luma event is
// called, its hero's title that name in two parts, when that event says it is,
// and how many have registered for the March to Freeze AI in every city,
// which it's one of. Its form signs people up for a march in any city, or to
// be told of one near them, as the one at March to Freeze AI does.
export default async function MarchSignupPage() {
  const [march, marches, signups, counts, guests] = await Promise.all([
    marchNow("uk-2027-04"),
    freezeMarchesNow(),
    freezeSignupCount(),
    freezeSignupCounts(),
    marchGuests("uk-2027-04"),
  ]);
  return (
    <main id="main">
      <JsonLd data={marchEventJsonLd(march)} />
      <MarchSignups signups={signups}>
        <FreezeChoice own="london">
          <SignupHero march={march} guests={guests} where={<SignupWhere />} {...HERO} />
          <SignupCase {...CASE} />
          <SignupDemand {...DEMAND} />
          <SignupTurnout goal={{ date: march.dateWritten, figure: march.signup.goal }} />
          <SignupPhotos {...PHOTOS} />
          <SignupDay march={march} {...DAY} />
          <SignupRegister
            form={
              <SignupFlow
                marches={marches}
                counts={counts}
                countries={cityCountries()}
                turnstileSiteKey={config.turnstileSiteKey}
              />
            }
            {...REGISTER}
          />
        </FreezeChoice>
      </MarchSignups>
    </main>
  );
}
