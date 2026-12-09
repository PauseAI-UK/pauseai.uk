import type { ReactNode } from "react";
import type { MarchRegisterResult } from "@/lib/march-registration";
import { m } from "./classes";
import Marker from "./Marker";
import SignupFlow from "./SignupFlow";

/**
 * The register band: what to expect, and the form and the cards after it,
 * SignupFlow sending to `register`, or another site's march's `form`.
 * `movement` is who the big tent is: PauseAI, unless the march says otherwise.
 */
export default function SignupRegister({
  register,
  form = <SignupFlow register={register} />,
  movement = "PauseAI is",
}: {
  register?: (input: unknown) => Promise<MarchRegisterResult>;
  form?: ReactNode;
  movement?: string;
}) {
  return (
    <section id="register" className={m("band")} aria-labelledby="register-title">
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

        {form}
      </div>
    </section>
  );
}
