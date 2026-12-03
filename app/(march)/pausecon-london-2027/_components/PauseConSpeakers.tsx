import Image from "next/image";
import { site } from "@/lib/content/site";
import { m } from "../../_components/classes";
import styles from "./pausecon.module.css";

/**
 * Some who have spoken at a PauseCon: what they are, and which PauseCons
 * they spoke at, where the organisers have said; and their photo, a file
 * of public/images/pausecon-speakers/. The photos are pausecon.org's of
 * them, a parliamentarian's official portrait from Parliament, Tim
 * Gowers's from Wikipedia, Andrea Miotti's from ControlAI's site and John
 * Sherman's own profile photo.
 */
const SPEAKERS: { name: string; photo: string; role?: string; where?: string }[] = [
  {
    name: "Stuart Russell",
    role: "Professor of Computer Science, UC Berkeley",
    where: "Brussels 2026, London 2026",
    photo: "stuart-russell",
  },
  {
    name: "Tim Gowers",
    photo: "tim-gowers",
    role: "⁂ Professor of Combinatorics, Collège de France, and Fields Medallist",
  },
  {
    name: "Brando Benifei MEP",
    role: "Lead architect of the EU AI Act",
    where: "Brussels 2026, London 2026",
    photo: "brando-benifei",
  },
  {
    name: "Dame Chi Onwurah MP",
    role: "Chair of the Commons Science, Innovation and Technology Committee",
    where: "London 2026",
    photo: "chi-onwurah",
  },
  {
    name: "Shami Chakrabarti",
    photo: "shami-chakrabarti",
    role: "⁂ Life peer, and director of Liberty from 2003 to 2016",
  },
  {
    name: "Lord Tim Clement-Jones",
    role: "Co-chair of the All-Party Parliamentary Group on AI",
    where: "London 2026",
    photo: "tim-clement-jones",
  },
  {
    name: "Lord Lionel Tarassenko",
    role: "Crossbench peer and President of Reuben College, Oxford",
    where: "London 2026",
    photo: "lionel-tarassenko",
  },
  {
    name: "Andrea Miotti",
    role: "Founder and CEO, ControlAI",
    where: "London 2026",
    photo: "andrea-miotti",
  },
  {
    name: "Victor Negrescu",
    role: "Vice-President, European Parliament",
    where: "Brussels 2026",
    photo: "victor-negrescu",
  },
  { name: "Connor Leahy", role: "CEO, Conjecture", where: "London 2025", photo: "connor-leahy" },
  {
    name: "John Sherman",
    role: "President, AI Risk Network",
    where: "Brussels 2026, London 2026",
    photo: "john-sherman",
  },
  {
    name: "Robert Miles",
    role: "YouTuber and AI safety communicator",
    where: "London 2025",
    photo: "robert-miles",
  },
  {
    name: "David Krueger",
    role: "Assistant Professor, University of Montreal",
    where: "London 2025",
    photo: "david-krueger",
  },
];

/** Past speakers, three across: each a round photo beside their name and what the organisers say of them; and under them all, a line crediting the photos whose licences ask for it. */
export default function PauseConSpeakers() {
  return (
    <section className={m("band")} aria-labelledby="speakers-title">
      <div className={`container ${m("stack-loose")}`}>
        <div className={`${m("split")} ${styles.foot}`}>
          <h2 className={m("heading")} id="speakers-title">
            Past speakers include
          </h2>
          <p className={m("prose")}>
            A selection of voices from previous PauseCons. The London 2027 lineup shall be announced soon.
          </p>
        </div>
        <ul className={styles.people}>
          {SPEAKERS.map(({ name, photo, role, where }) => (
            <li key={name} className={styles.person}>
              <Image
                className={styles.portrait}
                src={`/images/pausecon-speakers/${photo}.jpg`}
                alt=""
                width={72}
                height={72}
              />
              <div>
                <p className={styles.personName}>{name}</p>
                {role && <p className={styles.personRole}>{role}</p>}
                {where && <p className={styles.personWhere}>{where}</p>}
              </div>
            </li>
          ))}
        </ul>
        {/* The credit the licences of two sources ask for: Wikipedia's photo, and Parliament's official portraits. */}
        <p className={m("hint")}>
          ⁂ Photos: Tim Gowers by{" "}
          <a
            className={m("text-link")}
            href="https://commons.wikimedia.org/wiki/File:William_Timothy_Gowers_Oslo_2012.jpg"
            target="_blank"
            rel="noreferrer"
          >
            Gert-Martin Greuel
          </a>
          , CC BY-SA 2.0 DE, cropped. Official portraits of parliamentarians by{" "}
          <a className={m("text-link")} href="https://members.parliament.uk/" target="_blank" rel="noreferrer">
            UK Parliament
          </a>
          , CC BY 3.0.
        </p>
      </div>
    </section>
  );
}

/** Questions?: where to write to, in a shorter band. */
export function PauseConQuestions() {
  return (
    <section className={`${m("band band-white")} ${styles.questions}`} aria-labelledby="questions-title">
      <div className={`container ${m("split")} ${styles.level}`}>
        <h2 className={m("heading")} id="questions-title">
          Questions?
        </h2>
        <p className={m("lead")}>
          Email{" "}
          <a className={m("text-link")} href={`mailto:${site.contactEmail}`}>
            {site.contactEmail}
          </a>
        </p>
      </div>
    </section>
  );
}
