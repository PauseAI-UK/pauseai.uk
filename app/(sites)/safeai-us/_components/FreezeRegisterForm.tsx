"use client";

import { useState } from "react";
import { cardMotionProps } from "../../_components/card-motion";
import { m } from "../../_components/classes";
import SignupCards from "../../_components/SignupCards";
import SignupDone from "../../_components/SignupDone";
import { postJson } from "@/lib/ask-server";
import { freezeSignupWordsAt, type FreezeMarches } from "@/lib/content/safeai-us/march";
import { FREEZE_LOZENGES, FREEZE_SIGNUPS, type FreezeSignupId } from "@/lib/events/freeze-signups";
import type { MarchRegisterResult } from "@/lib/march-registration";
import styles from "../freeze.module.css";
import { routeBeside } from "../../_components/route-beside";
import FreezeSignupForm from "./FreezeSignupForm";

/** Where sign-up `id`'s route is from the march's page at `pathname` (routeBeside()). */
export const registerPath = (pathname: string, id: FreezeSignupId) => routeBeside(pathname, FREEZE_SIGNUPS[id].route);

/**
 * Sends the form to sign-up `id`'s route, from the page it's on, and gives
 * back its answer. Throws when there's no answer to give: offline, or the
 * server erred.
 */
export function registerForFreezeMarch(id: FreezeSignupId, input: unknown): Promise<MarchRegisterResult> {
  return postJson(registerPath(window.location.pathname, id), input);
}

/**
 * The March to Freeze AI's form (FreezeSignupForm), in the marches' register
 * band (SignupCards): it keeps each sign-up, past the spam check when
 * `turnstileSiteKey` is set, and once someone has signed up, a card says
 * so in its place, large, in the words of the sign-up they made, with the
 * address they gave, over the room the form had, as it's far shorter. Its
 * cards are light, whatever band they're in. It has no count of who's
 * registered. Its words say when each march is as `marches` has it.
 * `register` sends the form: each sign-up's own route unless a test gives
 * one.
 */
export default function FreezeRegisterForm({
  marches,
  turnstileSiteKey,
  register = registerForFreezeMarch,
}: {
  marches: FreezeMarches;
  turnstileSiteKey?: string;
  register?: (id: FreezeSignupId, input: unknown) => Promise<MarchRegisterResult>;
}) {
  // The sign-up last made, whose words the card after the form says.
  const [made, setMade] = useState<FreezeSignupId>(FREEZE_LOZENGES[0].places[0].signup);
  const done = freezeSignupWordsAt(marches)[made].done;
  return (
    <div className={styles.light}>
      <SignupCards
        holdHeight
        form={({ onRegistered, ...card }) => (
          <FreezeSignupForm
            marches={marches}
            register={register}
            onRegistered={(email, id) => {
              setMade(id);
              onRegistered(email);
            }}
            turnstileSiteKey={turnstileSiteKey}
            {...card}
          />
        )}
        after={({ email, motion, onLeft }) => (
          <div className={m("share-panel")} {...cardMotionProps(motion, onLeft)}>
            <SignupDone title={done.title} large>
              {done.detail(email)}
            </SignupDone>
          </div>
        )}
      />
    </div>
  );
}
