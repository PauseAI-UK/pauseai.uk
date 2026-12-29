import Image from "next/image";
import Link from "next/link";
import GoingFaces from "@/components/events/GoingFaces";
import type { March, PastMarch } from "@/lib/marches";
import type { FeaturedGuest } from "@/lib/going";
import { m } from "../../../_components/classes";
import HeroFacts from "../../../_components/HeroFacts";
import HeroFilm from "./HeroFilm";
import { FACES } from "../../../_components/SignupHero";
import SignupRegistered from "./SignupRegistered";

/**
 * The first screen of a past march's page, over its record's photo of the
 * day: a label saying it's past, its title, what we said of the day, when
 * and where it took place, and how many `registered`, with the faces of
 * the first `guests` Luma features. Under them a card for the next march:
 * its date and place, and a button to its sign-up. Beside them all its
 * film, to play, in a white frame: on a phone, above them. The film shows
 * a photo until it's played, and loads nothing before.
 */
export default function PastHero({
  march,
  nextMarch,
  registered = null,
  guests = [],
}: {
  march: PastMarch;
  /** The next march, as it stands. */
  nextMarch: March;
  /** How many registered for it: null when Luma can't say. */
  registered?: number | null;
  guests?: FeaturedGuest[];
}) {
  const { record } = march;
  return (
    <section className={m("hero hero-past")}>
      <div className={m("hero-backdrop")}>
        <Image src={record.photo} alt="" fill sizes="100vw" priority />
      </div>
      <div className={`container ${m("hero-inner hero-two")}`}>
        <div className={m("hero-words")}>
          <p className={m("hero-past-label")}>Past march</p>
          <h1 className={m("hero-title")}>
            <span>{record.title[0]}</span> <span className={m("hero-title-hit")}>{record.title[1]}</span>
          </h1>

          <p className={m("hero-lede")}>{record.lede}</p>
          <div className={m("hero-said")}>
            {record.said.map((said) => (
              <p key={said}>{said}</p>
            ))}
          </div>

          <HeroFacts march={march} past />

          <SignupRegistered count={registered}>
            {guests.length > 0 && <GoingFaces guests={guests.slice(0, FACES)} />}
          </SignupRegistered>

          <div className={m("hero-next")}>
            <p>
              <span className={m("hero-next-label")}>Next march</span>
              <strong>
                <time dateTime={nextMarch.dateIso}>{nextMarch.dateLong}</time> · {nextMarch.city}
              </strong>
            </p>
            <Link className={m("btn")} href={nextMarch.path}>
              Register
            </Link>
          </div>
        </div>

        <HeroFilm film={record.film} />
      </div>
    </section>
  );
}
