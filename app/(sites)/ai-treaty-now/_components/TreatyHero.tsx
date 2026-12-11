import { treatyHeroPhotos, treatyMarch } from "@/lib/content/ai-treaty-now/march";
import SignupHero from "../../_components/SignupHero";
import styles from "../treaty.module.css";
import HeroPhotos from "./HeroPhotos";

/**
 * The March for an AI Treaty's first screen: the marches' hero, with its
 * name, "AI Treaty" in its red and the year in white, over its photos.
 */
export default function TreatyHero() {
  return (
    <SignupHero
      march={treatyMarch}
      title={[
        "March for an",
        <span key="hit" className={styles["title-hit"]}>
          AI Treaty <span className={styles.year}>2027</span>
        </span>,
      ]}
      lede="Join the biggest ever demonstration for AI safety"
      photo={<HeroPhotos photos={treatyHeroPhotos} />}
    />
  );
}
