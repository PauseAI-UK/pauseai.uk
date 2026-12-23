import type { ReactNode } from "react";
import GoingFaces from "@/components/events/GoingFaces";
import { marchTitle, type March } from "@/lib/marches";
import type { FeaturedGuest } from "@/lib/going";
import { m } from "./classes";
import HeroFacts from "./HeroFacts";
import SignupGoing from "./SignupGoing";

/** How many of Luma's featured guests a hero shows. */
export const FACES = 3;

/**
 * The sign-up page's first screen: the march's name, when it is, the choice
 * of where to march, as the page's `where` (SignupWhere), and under it how
 * many have registered, with the faces of the first `guests` Luma features.
 * On a desktop the words sit over the photo's darker side; on a phone the
 * photo is a block of its own at the top, fading into the words. Its title
 * is the march's name in two parts, the second marked (marchTitle()), or a
 * page's own `title` in those parts, its `lede` the line under it, and its
 * `photo` what's behind them.
 */
export default function SignupHero({
  march,
  guests = [],
  title = marchTitle(march.name),
  lede,
  photo,
  where,
}: {
  march: March;
  guests?: FeaturedGuest[];
  title?: [ReactNode, ReactNode];
  lede: string;
  photo: ReactNode;
  where: ReactNode;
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
        {where}

        <SignupGoing>{guests.length > 0 && <GoingFaces guests={guests.slice(0, FACES)} />}</SignupGoing>
      </div>
    </section>
  );
}
