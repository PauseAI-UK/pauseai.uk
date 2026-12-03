import Link from "next/link";
import { PAUSECON_SIGN_UP_PATH } from "@/lib/conferences/pausecon-london-2027";
import { m } from "../../_components/classes";
import { HeroFact } from "../../_components/HeroFacts";
import HeroPhoto from "../../_components/HeroPhoto";
import { PAUSECON_PROGRAMME } from "./days";
import SignUpButton from "./SignUpButton";
import styles from "./pausecon.module.css";

/**
 * The page's opening, as a march's is: the last PauseCon's hall, darkened
 * towards the words, with the conference's name, what it is, when and
 * where, and the button to sign up, with a line under it saying what that
 * starts. Under it, overlapping the photo's foot, the five days as a
 * strip, which is a list on a phone. Each day leads to the form with that
 * day ticked, and the strip ends with the button.
 */
export default function PauseConHero() {
  return (
    <>
      <section className={m("hero")}>
        <HeroPhoto
          src="/images/pausecon-london-sept-2026/parliament-conference-hall.jpg"
          width={2400}
          height={1600}
          focus={50}
          phone="50% 35%"
        />
        <div className={`container ${m("hero-inner")}`}>
          <h1 className={m("hero-title")}>
            <span>PauseCon</span> <span className={m("hero-title-hit")}>London 2027</span>
          </h1>

          <p className={`${m("hero-lede")} ${styles.lede}`}>
            Five events over four days of training, talks and a headline evening panel, ending in what we hope will be
            the <strong>biggest AI safety lobby the world has ever seen</strong>. For the people building the movement
            to pause the development of superintelligence.
          </p>

          <div className={m("hero-facts")}>
            <HeroFact icon="calendar">
              <p className={m("hero-fact-words")}>
                <time dateTime="2027-02-27">27 February</time> to <time dateTime="2027-03-02">2 March 2027</time>
              </p>
            </HeroFact>
            <HeroFact icon="map-pin">
              <p className={m("hero-fact-words")}>London</p>
            </HeroFact>
          </div>

          <div className={m("hero-cta")}>
            <SignUpButton />
          </div>
          <p className={styles.heroNote}>
            ⁂ Free to attend. Choose the days you’re coming. Sign-ups close on Friday 12 February 2027.
          </p>
        </div>
      </section>

      <div className={`container ${styles.strip}`}>
        <div className={styles.stripCard}>
          <ol className={styles.stripDays} aria-label="The five days">
            {PAUSECON_PROGRAMME.map(({ day, when, what }) => (
              <li key={day}>
                <Link className={styles.stripDay} href={`${PAUSECON_SIGN_UP_PATH}?day=${day}`}>
                  <span className={styles.when}>{when}</span>
                  <span className={styles.what}>{what}</span>
                </Link>
              </li>
            ))}
          </ol>
          <div className={styles.stripAction}>
            <SignUpButton />
          </div>
        </div>
      </div>
    </>
  );
}
