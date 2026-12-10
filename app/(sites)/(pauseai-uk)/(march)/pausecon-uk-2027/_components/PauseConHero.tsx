import { m } from "../../../../_components/classes";
import { HeroFact } from "../../../../_components/HeroFacts";
import HeroPhoto from "../../../../_components/HeroPhoto";
import { pauseConSignupCopy } from "@/lib/content/pauseai-uk/pausecon-signup";
import DateBlock from "./DateBlock";
import { byDate, PAUSECON_PROGRAMME } from "./days";
import SignUpButton from "./SignUpButton";
import styles from "./pausecon.module.css";

/** The programme's events by their date, so Sunday's day and its evening panel share one. */
const DATES = byDate(PAUSECON_PROGRAMME, ({ day }) => day);

/**
 * The page's opening, as a march's is: the last PauseCon's hall, darkened
 * towards the words, with the conference's name, what it is, when and
 * where, and the button to sign up, beside a quieter one to the
 * programme, with a line under them saying what signing up starts. Under it, overlapping the photo's foot, the four
 * days as a strip, each its date as the form has it beside its events and their times, Sunday's two side by side;
 * a list on a phone; and at its end the button.
 */
export default function PauseConHero() {
  return (
    <>
      <section className={m("hero")}>
        <HeroPhoto
          src="/images/pauseai-uk/pausecon-london-sept-2026/parliament-conference-hall.jpg"
          width={2400}
          height={1600}
          focus={50}
          phone="50% 35%"
        />
        <div className={`container ${m("hero-inner")}`}>
          <h1 className={m("hero-title")}>
            <span>PauseCon UK</span> <span className={m("hero-title-hit")}>2027</span>
          </h1>

          <p className={`${m("hero-lede")} ${styles.lede}`}>
            Five events over four days of training, talks and a special guest panel, ending in what we hope will be the{" "}
            <strong>biggest AI safety lobby the world has ever seen</strong>. For the people building the movement to
            pause the development of superintelligence.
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
            <a className={m("btn btn-light")} href="#programme">
              See the programme
            </a>
          </div>
          <p className={styles.heroNote}>
            Free to attend. Choose the days you’re coming. Sign-ups close on Friday 12 February 2027.
          </p>
        </div>
      </section>

      <div className={`container ${styles.strip}`}>
        <div className={styles.stripCard}>
          <ol className={styles.stripDays} aria-label="The four days">
            {DATES.map(({ when, items }) => (
              <li key={when} className={styles.stripDay}>
                <DateBlock when={when} />
                <ul className={styles.stripEvents} aria-label={when}>
                  {items.map(({ day, what }) => (
                    <li key={day} className={styles.stripEvent}>
                      <span className={styles.what}>{what}</span>
                      <span className={styles.when}>{pauseConSignupCopy.events.day[day].times}</span>
                    </li>
                  ))}
                </ul>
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
