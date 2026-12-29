import type { ReactNode } from "react";
import { m } from "./classes";
import Marker from "./Marker";

/** The second of the demands: the law the march asks for, its heading and what it says. */
export type MarchLaw = { heading: string; body: ReactNode };

/**
 * What we want, as the march's Luma page puts it: a global treaty and the
 * march's `law` side by side, or the treaty alone for a `law` of null, then
 * its demand, `call`, highlighted, or none for a `call` of null. The treaty links to PauseAI's full proposal where
 * `proposal` is true.
 */
export default function SignupDemand({
  law,
  call,
  proposal,
}: {
  law: MarchLaw | null;
  call: string | null;
  proposal: boolean;
}) {
  return (
    <section className={m("band band-white")} aria-labelledby="demand-title">
      <div className={`container ${m("stack-wide")}`}>
        <h2 className={m("heading")} id="demand-title">
          <Marker type="highlight">What we want</Marker>
        </h2>

        <div className={law ? m("pair") : undefined}>
          <div className={m("stack-tight prose")}>
            <h3 className={m("subheading")}>A global treaty to pause frontier AI development</h3>
            <p>
              Implement a global, temporary pause on the training of the most powerful general AI systems, until we know
              how to build them safely and keep them under democratic control.
            </p>
            {proposal && (
              <p>
                <a className={m("text-link")} href="https://pauseai.info/proposal" target="_blank" rel="noreferrer">
                  See the full proposal
                </a>
              </p>
            )}
          </div>
          {law && (
            <div className={m("stack-tight prose")}>
              <h3 className={m("subheading")}>{law.heading}</h3>
              {law.body}
            </div>
          )}
        </div>

        <div className={m("statement")}>
          <p>It&rsquo;s time for the government to step in.</p>
          {call && (
            <p>
              <Marker type="highlight">{call}</Marker>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
