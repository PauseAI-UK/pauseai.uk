import { freezeHeroPhotos } from "@/lib/content/safeai-us/march";
import type { March } from "@/lib/marches";
import type { FeaturedGuest } from "@/lib/going";
import SignupHero from "../../_components/SignupHero";
import styles from "../freeze.module.css";
import FreezeWhere from "./FreezeWhere";
import HeroPhotos from "./HeroPhotos";

/**
 * The March to Freeze AI's first screen, for `march`, its march as it
 * stands: the marches' hero, with its
 * name, "Freeze AI" in its red and the year in white, over its photos,
 * when it is, with no place and no time zone, as it's at those times in
 * more than one city, the choice of where to march in place of the hero's
 * buttons (FreezeWhere), and how many have registered, with the faces of
 * the `guests` Luma features.
 */
export default function FreezeHero({ march, guests }: { march: March; guests?: FeaturedGuest[] }) {
  return (
    <SignupHero
      march={march}
      guests={guests}
      place={false}
      actions={<FreezeWhere />}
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
