import type { ReactNode } from "react";
import { m } from "./classes";
import Marker from "./Marker";

/** The second of the demands: the law the march asks for, its heading and what it says. */
export type MarchLaw = { heading: string; body: ReactNode };

/** The UK's: frontier AI legislation. */
const UK_LAW: MarchLaw = {
  heading: "Frontier AI legislation",
  body: (
    <p>
      The UK has no specific legal standards for AI. No regulator oversees frontier AI development. And UK law does not
      reliably hold developers liable for damage or deaths caused by their models, even when the danger is predictable,
      preventable and uniquely enabled by AI. In short,{" "}
      <strong>
        UK law neither requires developers to guard against frontier AI risks, nor exposes them to any financial
        consequence if they fail to do so.
      </strong>
    </p>
  ),
};

/**
 * What we want, as the march's Luma page puts it: a global treaty and `law`
 * side by side, then the march's demand, `call`, highlighted. Both are the
 * UK's unless another site's march gives its own, and a `call` of null leaves
 * the demand out. The treaty links to
 * PauseAI's full proposal unless `proposal` is false.
 */
export default function SignupDemand({
  law = UK_LAW,
  call = "We call on the Prime Minister to introduce frontier AI legislation to prevent catastrophe.",
  proposal = true,
}: {
  law?: MarchLaw;
  call?: string | null;
  proposal?: boolean;
}) {
  return (
    <section className={m("band band-white")} aria-labelledby="demand-title">
      <div className={`container ${m("stack-wide")}`}>
        <h2 className={m("heading")} id="demand-title">
          <Marker type="highlight">What we want</Marker>
        </h2>

        <div className={m("pair")}>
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
          <div className={m("stack-tight prose")}>
            <h3 className={m("subheading")}>{law.heading}</h3>
            {law.body}
          </div>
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
