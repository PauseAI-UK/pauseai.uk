"use client";

import { m } from "../../_components/classes";
import SignupForm from "../../_components/SignupForm";
import type { MarchRegisterResult } from "@/lib/march-registration";
import { treatyFormCopy, treatyMarch } from "@/lib/content/ai-treaty-now/march";
import styles from "../treaty.module.css";

/** Registering for the march isn't open: it has no Luma event, nor anywhere to keep who signs up. */
async function notOpen(): Promise<MarchRegisterResult> {
  return { ok: false, reason: "luma-failed" };
}

/** What the form does once someone has registered, or its card has swapped out: nothing, as neither happens. */
export const stay = () => {};

/**
 * The March for an AI Treaty's form, in the marches' register band, by
 * itself, without the share card after it: it says registering isn't open
 * yet. Its card is light, whatever band it's in. It has no count of who's
 * registered, nor a privacy policy to link to yet.
 */
export default function TreatyRegisterForm() {
  return (
    <div className={styles.light}>
      <div className={m("card-wrap")}>
        <SignupForm
          signups={null}
          register={notOpen}
          onRegistered={stay}
          motion="still"
          onLeft={stay}
          copy={treatyFormCopy}
          lumaUrl={treatyMarch.lumaUrl}
          privacyHref={null}
        />
      </div>
    </div>
  );
}
