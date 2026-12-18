import SignupCase from "../_components/SignupCase";
import SignupDay from "../_components/SignupDay";
import SignupDemand from "../_components/SignupDemand";
import SignupPhotos from "../_components/SignupPhotos";
import SignupRegister from "../_components/SignupRegister";
import MarchSignups from "../_components/MarchSignups";
import { freezeInvolved, freezeLaw, freezePress, freezeStaircasePhotos } from "@/lib/content/safeai-us/march";
import { freezeMarchesNow, marchGuests, marchNow, marchSignupCount } from "@/lib/events/march.server";
import { config } from "@/lib/server/config.server";
import FreezeChoice from "./_components/FreezeChoice";
import FreezeHero from "./_components/FreezeHero";
import FreezeMarching from "./_components/FreezeMarching";
import FreezeRegisterForm from "./_components/FreezeRegisterForm";
import styles from "./freeze.module.css";

// The March to Freeze AI's landing page: the marches' sign-up, in San
// Francisco, when its Luma event says it is, with how many have registered
// on that event and some of their faces. Its form says when each march it
// signs people up for is, the same way. Its form keeps each sign-up, past the spam check. What we want and Register for the march are bands of its blue. Why
// we're marching's and On the day's headings turn white as their red
// highlights draw in.
export default async function FreezePage() {
  const [march, marches, signups, guests] = await Promise.all([
    marchNow("freeze-2027-02"),
    freezeMarchesNow(),
    marchSignupCount("freeze-2027-02"),
    marchGuests("freeze-2027-02"),
  ]);
  return (
    <main id="main">
      <MarchSignups signups={signups} beside="signups">
        <FreezeChoice>
          <FreezeHero march={march} guests={guests} />
          <div className={styles["white-on-marks"]}>
            <SignupCase believers="Millions of people across America" />
          </div>
          <FreezeMarching />
          <div className={styles["blue-band"]}>
            <SignupDemand law={freezeLaw} call={null} proposal={false} />
          </div>
          <SignupPhotos photos={freezeStaircasePhotos} press={freezePress} />
          <div className={styles["white-on-marks"]}>
            <SignupDay march={march} involved={freezeInvolved} />
          </div>
          <div className={styles["blue-band"]}>
            <SignupRegister
              form={<FreezeRegisterForm marches={marches} turnstileSiteKey={config.turnstileSiteKey} />}
              movement="We are"
            />
          </div>
        </FreezeChoice>
      </MarchSignups>
    </main>
  );
}
