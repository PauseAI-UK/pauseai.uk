"use client";

import type { ComponentProps } from "react";
import FreezeRegisterForm from "../../../_components/FreezeRegisterForm";
import ShareCard from "./ShareCard";

/**
 * The March to Freeze AI's form on PauseAI UK's page (FreezeRegisterForm):
 * once someone has registered for London's march, the share card, which can
 * start the form again for someone else.
 */
export default function SignupFlow(form: Omit<ComponentProps<typeof FreezeRegisterForm>, "afterOwn">) {
  return (
    <FreezeRegisterForm
      {...form}
      afterOwn={({ email, again, motion, onLeft }) => (
        <ShareCard
          march={form.marches.london}
          email={email}
          onRegisterAnother={again}
          motion={motion}
          onLeft={onLeft}
        />
      )}
    />
  );
}
