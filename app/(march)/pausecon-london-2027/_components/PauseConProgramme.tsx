import Image from "next/image";
import type { ReactNode } from "react";
import { m } from "../../_components/classes";
import { PAUSECON_PROGRAMME } from "./days";
import SignUpButton from "./SignUpButton";
import styles from "./pausecon.module.css";

/** What happens on each day, in the days' order (PAUSECON_PROGRAMME). */
const DAYS: ReactNode[] = [
  <p key="saturday">
    Training in the morning, built on first-hand experience from our street stalls and flyering days, then teams out
    canvassing in the afternoon for our next march on 10 April.
  </p>,
  <p key="sunday">Talks and workshops, with time to meet other members from the UK and abroad.</p>,
  <p key="panel">
    Special guests speaking in front of an audience of <strong>up to 500</strong>. Places are limited, so we’ll ask a
    few extra questions when you sign up.
  </p>,
  <p key="monday">
    Talks and workshops in the morning, then a poster competition in the afternoon, with groups competing to put up as
    many posters as they can.
  </p>,
  <div key="lobby" className={m("stack-tight")}>
    <p>
      A target of <strong>1,000 people</strong> at Westminster, meeting their MPs and asking them to back a pause.
    </p>
    <p>
      We’ll use your postcode to match you to your MP. Meetings will work through Parliament’s{" "}
      <strong>green-card system</strong>: in Central Lobby you can fill in a green card requesting your MP to come out
      and meet with you; Parliament’s staff will then deliver this to them. MPs aren’t always free to come out, so it
      will be worth emailing your one beforehand to let them know you’re coming. We will send reminders and suggested
      templates.
    </p>
    <p>
      Not based in the UK? You can’t meet an MP as a constituent, but committed volunteers from abroad will be critical
      in reaching that scale and in running the day, from stewarding to deliveries of materials.
    </p>
  </div>,
];

/**
 * The programme: its introduction beside the heading, a wide photo of
 * everyone at the last PauseCon, then a row for each day, its date and name
 * at the left and what happens at the right, and the button to sign up.
 */
export default function PauseConProgramme() {
  return (
    <section id="programme" className={m("band band-white")} aria-labelledby="programme-title">
      <div className={`container ${m("stack-loose")}`}>
        <div className={`${m("split")} ${styles.foot}`}>
          <h2 className={m("heading")} id="programme-title">
            Programme
          </h2>
          <p className={m("prose")}>
            The full four-day schedule for PauseCon London 2027 will be published here closer to the time. In the
            meantime, here’s what each day looks like:
          </p>
        </div>

        <Image
          className={styles.photo}
          src="/images/pausecon/london-2026-group-cheering.jpg"
          alt="⁂ Everyone at PauseCon London in September 2026 cheering with their arms raised, in front of two orange PauseCon banners"
          width={2400}
          height={999}
          sizes="(max-width: 1188px) 100vw, 1140px"
        />

        <ol className={`${styles.rows} ${m("prose")}`}>
          {PAUSECON_PROGRAMME.map(({ when, what }, day) => (
            <li key={when} className={styles.row}>
              <h3>
                <span className={styles.when}>{when}</span>
                <br />
                <span className={styles.what}>{what}</span>
              </h3>
              {DAYS[day]}
            </li>
          ))}
        </ol>

        <div>
          <SignUpButton />
        </div>
      </div>
    </section>
  );
}
