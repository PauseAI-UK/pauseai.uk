import { treatyHeroPhotos, treatyMarch } from "@/lib/content/ai-treaty-now/march";
import type { FeaturedGuest } from "@/lib/going";
import SignupHero from "../../_components/SignupHero";
import styles from "../treaty.module.css";
import HeroPhotos from "./HeroPhotos";

/**
 * The March for an AI Treaty's first screen: the marches' hero, with its
 * name, "AI Treaty" in its red and the year in white, over its photos,
 * and how many have registered, with the faces of the `guests` Luma
 * features.
 */
export default function TreatyHero({ guests }: { guests?: FeaturedGuest[] }) {
  return (
    <SignupHero
      march={treatyMarch}
      guests={guests}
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
