import { novemberMarch } from "@/lib/content/pauseai-uk/march";
import { m } from "../../../_components/classes";
import Marker from "../../../_components/Marker";

type Step = { date: string; figure: string; note: string; goal?: boolean };

/* The turnouts before the November 2026 march, oldest first. */
const EARLIER: Step[] = [
  { date: "June 2025", figure: "60", note: "Our biggest protest of 2025" },
  { date: "February 2026", figure: "300", note: "Five times bigger" },
];

/* The November 2026 march's. */
const NOVEMBER: Step = {
  date: novemberMarch.dateWritten,
  figure: novemberMarch.record.turnout,
  note: "Our biggest march so far",
};

/** The next march's date, written out, and the turnout we hope for. */
export type TurnoutGoal = { date: string; figure: string };

/**
 * Our protests are growing: the turnouts so far, then, on the sign-up, the
 * next march's `goal`, circled, on its date as it stands. The page of a
 * march that's past has no goal, and ends at its own turnout.
 */
export default function SignupTurnout({ goal }: { goal: TurnoutGoal | null }) {
  const past = goal === null;
  const steps: Step[] = past
    ? [...EARLIER, NOVEMBER]
    : [...EARLIER, NOVEMBER, { ...goal, note: "Our goal this time", goal: true }];
  return (
    <section className={m("band band-turnout")} aria-labelledby="turnout-title">
      <div className={`container ${m("stack-wide")}`}>
        <div className={m("stack")}>
          <h2 className={m("heading")} id="turnout-title">
            Our protests are growing
          </h2>
          <p className={m("turnout-intro")}>
            For the past 3 years,{" "}
            <strong>PauseAI UK has consistently held the largest rallies for AI safety in the world</strong>.{" "}
            {past
              ? "Each time has been bigger than the last."
              : "Each time is bigger than the last and this march will be no exception."}
          </p>
        </div>
        <ol className={m("turnout")}>
          {steps.map((step) => (
            <li key={step.date}>
              <p className={m("turnout-date")}>{step.date}</p>
              <p className={m("turnout-figure")}>
                {step.goal ? <Marker type="circle">{step.figure}</Marker> : step.figure}
              </p>
              <p>{step.note}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
