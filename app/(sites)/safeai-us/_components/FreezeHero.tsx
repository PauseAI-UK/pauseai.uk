import { freezeHeroPhotos } from "@/lib/content/safeai-us/march";
import type { March } from "@/lib/marches";
import type { FeaturedGuest } from "@/lib/going";
import SignupHero from "../../_components/SignupHero";
import SignupWhere from "../../_components/SignupWhere";
import styles from "../freeze.module.css";
import HeroPhotos from "./HeroPhotos";

/**
 * The March to Freeze AI's first screen, for `march`, its march as it
 * stands: the marches' hero, with its
 * name, "Freeze AI" in its blue, over its photos,
 * when it is, with no time zone, as it's at those times in more than one
 * city, the choice of where to march (SignupWhere), and how many have registered, with the faces of
 * the `guests` Luma features.
 */
export default function FreezeHero({ march, guests }: { march: March; guests?: FeaturedGuest[] }) {
  return (
    <SignupHero
      march={march}
      guests={guests}
      where={<SignupWhere />}
      title={[
        "March to",
        <span key="hit" className={styles["title-hit"]}>
          Freeze AI
        </span>,
      ]}
      lede="Join the biggest ever demonstration for AI safety"
      photo={<HeroPhotos photos={freezeHeroPhotos} />}
    />
  );
}
