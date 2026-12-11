import SignupCase from "../../_components/SignupCase";
import SignupDay from "../../_components/SignupDay";
import SignupDemand from "../../_components/SignupDemand";
import SignupPhotos from "../../_components/SignupPhotos";
import SignupRegister from "../../_components/SignupRegister";
import {
  treatyInvolved,
  treatyLaw,
  treatyMarch,
  treatyPress,
  treatyStaircasePhotos,
} from "@/lib/content/ai-treaty-now/march";
import { config } from "@/lib/server/config.server";
import TreatyHero from "../_components/TreatyHero";
import TreatyMarching from "../_components/TreatyMarching";
import TreatyRegisterForm from "../_components/TreatyRegisterForm";
import styles from "../treaty.module.css";

// The March for an AI Treaty's landing page: the marches' sign-up, in San
// Francisco, without how many have registered, as there's no Luma event to
// ask. Its form keeps each sign-up, past the spam check. What we want and Register for the march are bands of its blue. Why
// we're marching's and On the day's headings turn white as their red
// highlights draw in.
export default function TreatyPage() {
  return (
    <main id="main">
      <TreatyHero />
      <div className={styles["white-on-marks"]}>
        <SignupCase believers="Millions of people across America" />
      </div>
      <TreatyMarching />
      <div className={styles["blue-band"]}>
        <SignupDemand law={treatyLaw} call={null} proposal={false} />
      </div>
      <SignupPhotos photos={treatyStaircasePhotos} press={treatyPress} />
      <div className={styles["white-on-marks"]}>
        <SignupDay march={treatyMarch} involved={treatyInvolved} />
      </div>
      <div className={styles["blue-band"]}>
        <SignupRegister form={<TreatyRegisterForm turnstileSiteKey={config.turnstileSiteKey} />} movement="We are" />
      </div>
    </main>
  );
}
