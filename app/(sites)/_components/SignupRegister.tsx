import type { ReactNode } from "react";
import { m } from "./classes";
import Marker from "./Marker";

/**
 * The register band: what to expect, and the march's `form`, with whatever
 * cards come after it. `movement` is who the big tent is, as the sentence
 * starts: "PauseAI is", "We are".
 */
export default function SignupRegister({ form, movement }: { form: ReactNode; movement: string }) {
  return (
    <section className={m("band")} aria-labelledby="register-title">
      <div className={`container ${m("split register")}`}>
        <div className={m("stack prose")}>
          <h2 className={m("heading")} id="register-title">
            <Marker type="highlight">Register for the march</Marker>
          </h2>
          <p>Registering helps us know how many people to expect and lets us keep you updated before the day.</p>

          <div className={m("stack-tight register-expect")}>
            <h3 className={m("subheading")}>What to expect</h3>
            <ul className={m("register-list")}>
              <li>
                This event will be <strong>family friendly, law-abiding and strictly non-violent</strong>.
              </li>
              <li>
                {movement} a <strong>big tent</strong> movement. Everyone is welcome, whatever their politics.
              </li>
              <li>We will coordinate with the police ahead of the march.</li>
            </ul>
          </div>
        </div>

        {/* What a link to the form lands on: the band's top while the form is beside its words, and the form itself once it's under them. */}
        <div id="register" className={m("register-form")}>
          {form}
        </div>
      </div>
    </section>
  );
}
