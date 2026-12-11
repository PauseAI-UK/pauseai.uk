"use client";

import { useEffect, useRef, useState } from "react";
import { m } from "../../_components/classes";
import SignupDone from "../../_components/SignupDone";
import SignupForm from "../../_components/SignupForm";
import { postJson } from "@/lib/ask-server";
import type { MarchRegisterResult } from "@/lib/march-registration";
import { treatyFormAsks, treatyFormCopy, treatyMarch, treatyRegisteredCopy } from "@/lib/content/ai-treaty-now/march";
import { TREATY_REGISTER_PATH } from "@/lib/site-hosts";
import styles from "../treaty.module.css";

/**
 * Sends the form to the march's route (TREATY_REGISTER_PATH) and gives back
 * its answer. Throws when there's no answer to give: offline, or the
 * server erred.
 */
export function registerForTreatyMarch(input: unknown): Promise<MarchRegisterResult> {
  return postJson(TREATY_REGISTER_PATH, input);
}

/** What the form does once its card has swapped out: nothing, as its card stays still. */
export const stay = () => {};

/**
 * The March for an AI Treaty's form, in the marches' register band: it
 * keeps each sign-up, past the spam check when `turnstileSiteKey` is set,
 * and once someone has registered, says so in its place, with the address
 * they gave. Its card is light, whatever band it's in. It has no count of
 * who's registered, nor a privacy policy to link to yet. `register` sends
 * the form: the march's own route unless a test gives one.
 */
export default function TreatyRegisterForm({
  turnstileSiteKey,
  register = registerForTreatyMarch,
}: {
  turnstileSiteKey?: string;
  register?: (input: unknown) => Promise<MarchRegisterResult>;
}) {
  const [email, setEmail] = useState<string>();
  const done = useRef<HTMLDivElement>(null);

  // The button pressed has gone with the form, so focus goes to what took its place, for a screen reader to say.
  useEffect(() => {
    if (email === undefined) return;
    done.current!.querySelector<HTMLElement>("[data-focus-first]")!.focus();
  }, [email]);

  return (
    <div className={styles.light}>
      <div className={m("card-wrap")}>
        {email === undefined ? (
          <SignupForm
            signups={null}
            register={register}
            onRegistered={setEmail}
            motion="still"
            onLeft={stay}
            copy={treatyFormCopy}
            lumaUrl={treatyMarch.lumaUrl}
            privacyHref={null}
            asks={treatyFormAsks}
            turnstileSiteKey={turnstileSiteKey}
          />
        ) : (
          <div ref={done} className={m("share-panel")}>
            <SignupDone title={treatyRegisteredCopy.title}>{treatyRegisteredCopy.detail(email)}</SignupDone>
          </div>
        )}
      </div>
    </div>
  );
}
