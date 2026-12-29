"use client";

import { march } from "@/lib/content/pauseai-uk/march";
import { marchFormCopy, type MarchFormCopy } from "@/lib/content/march-form";
import type { MarchRegisterResult } from "@/lib/march-registration";
import type { MarchSaid } from "@/lib/marches";
import { useSignups } from "../../../_components/MarchSignups";
import SignupCards from "../../../_components/SignupCards";
import ShareCard from "./ShareCard";
import SignupForm from "../../../_components/SignupForm";
import { registerForMarch } from "./register";

/**
 * The register band's cards (SignupCards): the form, then, once registered,
 * the share card, which can start the form again for someone else.
 * `register` sends the form; it's app/api/march/register unless a test or
 * the gallery gives one. The form shows the count from the MarchSignups
 * around it, and its words are `copy`, offering `lumaUrl`, the next march's
 * unless given another, if registering fails (SignupForm).
 */
export default function SignupFlow({
  said,
  register = registerForMarch,
  copy = marchFormCopy,
  lumaUrl = march.lumaUrl,
}: {
  /** The next march as it stands, as the share card says when and where it is. */
  said: MarchSaid;
  register?: (input: unknown) => Promise<MarchRegisterResult>;
  copy?: MarchFormCopy;
  lumaUrl?: string | null;
}) {
  const count = useSignups();
  return (
    <SignupCards
      form={(card) => (
        <SignupForm
          signups={count}
          register={register}
          copy={copy}
          lumaUrl={lumaUrl}
          privacyHref="/privacy"
          asks={march.signup.asks}
          {...card}
        />
      )}
      after={({ email, again, motion, onLeft }) => (
        <ShareCard march={said} email={email} onRegisterAnother={again} motion={motion} onLeft={onLeft} />
      )}
    />
  );
}
