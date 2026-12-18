import { freezeHeroPhotos, freezeMarch } from "@/lib/content/safeai-us/march";
import type { FeaturedGuest } from "@/lib/going";
import SignupHero from "../../_components/SignupHero";
import styles from "../freeze.module.css";
import HeroPhotos from "./HeroPhotos";

/**
 * The March to Freeze AI's first screen: the marches' hero, with its
 * name, "Freeze AI" in its red and the year in white, over its photos,
 * and how many have registered, with the faces of the `guests` Luma
 * features.
 */
export default function FreezeHero({ guests }: { guests?: FeaturedGuest[] }) {
  return (
    <SignupHero
      march={freezeMarch}
      guests={guests}
      zone
      title={[
        "March to",
        <span key="hit" className={styles["title-hit"]}>
          Freeze AI <span className={styles.year}>2027</span>
        </span>,
      ]}
      lede="Join the biggest ever demonstration for AI safety"
      photo={<HeroPhotos photos={freezeHeroPhotos} />}
    />
  );
}
