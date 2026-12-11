"use client";

import { cardMotionProps } from "../../_components/card-motion";
import { m } from "../../_components/classes";
import SignupCards from "../../_components/SignupCards";
import SignupDone from "../../_components/SignupDone";
import SignupForm from "../../_components/SignupForm";
import { postJson } from "@/lib/ask-server";
import type { MarchRegisterResult } from "@/lib/march-registration";
import { treatyFormAsks, treatyFormCopy, treatyMarch, treatyRegisteredCopy } from "@/lib/content/ai-treaty-now/march";
import styles from "../treaty.module.css";

/**
 * Where the march's route is from its page at `pathname`: beside it, so
 * /register at AI Treaty Now's address, where the page is at the top, and
 * under its folder at an address that serves it there, such as a deploy
 * preview's (proxy.ts).
 */
export const registerPath = (pathname: string) => `${pathname === "/" ? "" : pathname}/register`;

/**
 * Sends the form to the march's route, from the page it's on, and gives
 * back its answer. Throws when there's no answer to give: offline, or the
 * server erred.
 */
export function registerForTreatyMarch(input: unknown): Promise<MarchRegisterResult> {
  return postJson(registerPath(window.location.pathname), input);
}

/**
 * The March for an AI Treaty's form, in the marches' register band
 * (SignupCards): it keeps each sign-up, past the spam check when
 * `turnstileSiteKey` is set, and once someone has registered, a card says
 * so in its place, large, with the address they gave, over the room the
 * form had, as it's far shorter. Its cards are light,
 * whatever band they're in. It has no count of who's registered, nor a
 * privacy policy to link to yet. `register` sends the form: the march's
 * own route unless a test gives one.
 */
export default function TreatyRegisterForm({
  turnstileSiteKey,
  register = registerForTreatyMarch,
}: {
  turnstileSiteKey?: string;
  register?: (input: unknown) => Promise<MarchRegisterResult>;
}) {
  return (
    <div className={styles.light}>
      <SignupCards
        holdHeight
        form={(card) => (
          <SignupForm
            signups={null}
            register={register}
            copy={treatyFormCopy}
            lumaUrl={treatyMarch.lumaUrl}
            privacyHref={null}
            asks={treatyFormAsks}
            turnstileSiteKey={turnstileSiteKey}
            {...card}
          />
        )}
        after={({ email, motion, onLeft }) => (
          <div className={m("share-panel")} {...cardMotionProps(motion, onLeft)}>
            <SignupDone title={treatyRegisteredCopy.title} large>
              {treatyRegisteredCopy.detail(email)}
            </SignupDone>
          </div>
        )}
      />
    </div>
  );
}
