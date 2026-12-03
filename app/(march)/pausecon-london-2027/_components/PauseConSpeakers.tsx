import { site } from "@/lib/content/site";
import { m } from "../../_components/classes";
import styles from "./pausecon.module.css";

/** Some who have spoken at a PauseCon: what they are, and which PauseCons they spoke at, where the organisers have said. */
const SPEAKERS: { name: string; initials: string; role?: string; where?: string }[] = [
  {
    name: "Stuart Russell",
    initials: "SR",
    role: "Professor of Computer Science, UC Berkeley",
    where: "Brussels 2026, London 2026",
  },
  { name: "Tim Gowers", initials: "TG" },
  {
    name: "Brando Benifei MEP",
    initials: "BB",
    role: "Lead architect of the EU AI Act",
    where: "Brussels 2026, London 2026",
  },
  {
    name: "Dame Chi Onwurah MP",
    initials: "CO",
    role: "Chair of the Commons Science, Innovation and Technology Committee",
    where: "London 2026",
  },
  { name: "Shami Chakrabarti", initials: "SC" },
  {
    name: "Lord Tim Clement-Jones",
    initials: "TC",
    role: "Co-chair of the All-Party Parliamentary Group on AI",
    where: "London 2026",
  },
  {
    name: "Lord Lionel Tarassenko",
    initials: "LT",
    role: "Crossbench peer and President of Reuben College, Oxford",
    where: "London 2026",
  },
  { name: "Andrea Miotti", initials: "AM", role: "Founder and CEO, ControlAI", where: "London 2026" },
  { name: "Victor Negrescu", initials: "VN", role: "Vice-President, European Parliament", where: "Brussels 2026" },
  { name: "Connor Leahy", initials: "CL", role: "CEO, Conjecture", where: "London 2025" },
  { name: "John Sherman", initials: "JS", role: "President, AI Risk Network", where: "Brussels 2026, London 2026" },
  { name: "Robert Miles", initials: "RM", role: "YouTuber and AI safety communicator", where: "London 2025" },
  { name: "David Krueger", initials: "DK", role: "Assistant Professor, University of Montreal", where: "London 2025" },
];

/** Past speakers, three across: each a round picture, their initials for now, beside their name and what the organisers say of them. */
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
          {SPEAKERS.map(({ name, initials, role, where }) => (
            <li key={name} className={styles.person}>
              <span className={styles.face} aria-hidden="true">
                {initials}
              </span>
              <div>
                <p className={styles.personName}>{name}</p>
                {role && <p className={styles.personRole}>{role}</p>}
                {where && <p className={styles.personWhere}>{where}</p>}
              </div>
            </li>
          ))}
        </ul>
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
