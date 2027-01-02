import SignupCase from "../_components/SignupCase";
import SignupDay from "../_components/SignupDay";
import SignupDemand from "../_components/SignupDemand";
import SignupPhotos from "../_components/SignupPhotos";
import SignupRegister from "../_components/SignupRegister";
import MarchSignups from "../_components/MarchSignups";
import FreezeChoice from "../_components/FreezeChoice";
import FreezeRegisterForm from "../_components/FreezeRegisterForm";
import { freezeInvolved, freezePress, freezeStaircasePhotos } from "@/lib/content/safeai-us/march";
import {
  freezeGuests,
  freezeMarchesNow,
  freezeSignupCount,
  freezeSignupCounts,
  marchNow,
} from "@/lib/events/march.server";
import { config } from "@/lib/server/config.server";
import { cityCountries } from "@/lib/supporters/cities.server";
import FreezeHero from "./_components/FreezeHero";
import FreezeMarching from "./_components/FreezeMarching";
import FreezeOrganisers from "./_components/FreezeOrganisers";
import styles from "./freeze.module.css";

// The March to Freeze AI's landing page: the marches' sign-up, in San
// Francisco, when its Luma event says it is, with how many have registered
// for the march in every city, and some of the faces of those going to each. Its form says when each march is
// the same way, and offers every country with a city in the list of the world's
// cities, with how many are going to each march under it. Its form keeps each sign-up, past the spam check. What we want and
// Register for the march are bands of its blue. Why we're marching's, On the day's and Meet the organisers' headings turn white as their blue
// highlights draw in.
export default async function FreezePage() {
  const [march, marches, signups, counts, guests] = await Promise.all([
    marchNow("freeze-2027-02"),
    freezeMarchesNow(),
    freezeSignupCount(),
    freezeSignupCounts(),
    freezeGuests(),
  ]);
  return (
    <main id="main" className={styles["with-hero"]}>
      <MarchSignups signups={signups} beside="signups">
        <FreezeChoice own="san-francisco">
          <FreezeHero march={march} guests={guests} />
          <div className={styles["white-on-marks"]}>
            <SignupCase believers="Millions of people now" />
          </div>
          <FreezeMarching />
          <div className={styles["blue-band"]}>
            <SignupDemand law={null} call={null} proposal={false} />
          </div>
          <SignupPhotos photos={freezeStaircasePhotos} press={freezePress} />
          <div className={styles["white-on-marks"]}>
            <SignupDay march={march} involved={freezeInvolved} />
          </div>
          <div className={styles["blue-band"]}>
            <SignupRegister
              form={
                <div className={styles.light}>
                  <FreezeRegisterForm
                    marches={marches}
                    counts={counts}
                    countries={cityCountries()}
                    turnstileSiteKey={config.turnstileSiteKey}
                  />
                </div>
              }
              movement="We are"
            />
          </div>
          <div className={styles["white-on-marks"]}>
            <FreezeOrganisers />
          </div>
        </FreezeChoice>
      </MarchSignups>
    </main>
  );
}
