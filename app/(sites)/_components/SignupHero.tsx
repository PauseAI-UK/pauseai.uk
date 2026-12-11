import type { ReactNode } from "react";
import GoingFaces from "@/components/events/GoingFaces";
import type { March } from "@/lib/content/pauseai-uk/march";
import type { FeaturedGuest } from "@/lib/going";
import { m } from "./classes";
import HeroFacts from "./HeroFacts";
import HeroPhoto from "./HeroPhoto";
import SignupGoing from "./SignupGoing";

/** How many of Luma's featured guests a hero shows. */
export const FACES = 3;

/**
 * The sign-up page's first screen: the march's name, when and where, the
 * buttons to the form and to the day's details, and under them how many
 * have registered, with the faces of the first `guests` Luma features. On a
 * desktop the words sit over the photo's darker side; on a phone the photo
 * is a block of its own at the top, fading into the words. Its `title` is
 * the march's name in two parts, the second marked, its `lede` the line
 * under it, and its `photo` what's behind them.
 */
export default function SignupHero({
  march,
  guests = [],
  title = ["March Against", "AI Extinction"],
  lede = "Join us for the biggest ever demonstration for AI safety",
  // The woman with the sign is 56% of the way across the photo.
  photo = (
    <HeroPhoto
      src="/pauseai-uk/images/march-signup/hero-march.jpg"
      width={1524}
      height={716}
      focus={56}
      phone="60% 100%"
    />
  ),
}: {
  march: March;
  guests?: FeaturedGuest[];
  title?: [ReactNode, ReactNode];
  lede?: string;
  photo?: ReactNode;
}) {
  return (
    <section className={m("hero")}>
      {photo}
      <div className={`container ${m("hero-inner")}`}>
        <h1 className={m("hero-title")}>
          <span>{title[0]}</span> <span className={m("hero-title-hit")}>{title[1]}</span>
        </h1>

        <p className={m("hero-lede")}>{lede}</p>

        <HeroFacts march={march} />

        <div className={m("hero-cta")}>
          <a className={m("btn")} href="#register">
            Register now
          </a>
          <a className={m("btn btn-light")} href="#on-the-day">
            See all details
          </a>
        </div>

        <SignupGoing>{guests.length > 0 && <GoingFaces guests={guests.slice(0, FACES)} />}</SignupGoing>
      </div>
    </section>
  );
}
