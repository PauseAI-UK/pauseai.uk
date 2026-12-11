"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { filledFormPath } from "@/lib/campaigns/form-fill";
import { PAUSECON_PATH, type PauseConSignupResult } from "@/lib/conferences/pausecon-uk-2027";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { m } from "../../../../_components/classes";
import SignUpAlready from "./SignUpAlready";
import SignUpDone from "./SignUpDone";
import SignUpForm, { type PauseConSignedUp } from "./SignUpForm";
import { sendPauseConSignUp } from "./sign-up";
import styles from "./pausecon.module.css";

/**
 * PauseCon UK 2027's sign-up page: a link back to the conference's
 * page, for more about it, over the form, a card for each of its parts. Once the form is sent, what
 * became of each day takes its place, and the page's heading goes; or that the email has signed up
 * already, under the heading still. Not `open`, before staff have set the conference up, it says
 * only that. Not `bedsOpen`, the form offers no accommodation. `lobbyCampaign` is the path of the lobby's
 * campaign, once staff have made it, which the page after signing up links a constituent to, its form filled in
 * with what they gave here. `signUp` sends the form: the site's own route unless a test or the gallery gives one.
 */
export default function PauseConSignUp({
  open,
  bedsOpen,
  lobbyCampaign,
  turnstileSiteKey,
  signUp = sendPauseConSignUp,
}: {
  open: boolean;
  bedsOpen: boolean;
  lobbyCampaign?: string;
  turnstileSiteKey?: string;
  signUp?: (input: unknown) => Promise<PauseConSignupResult>;
}) {
  const [after, setAfter] = useState<{ result: PauseConSignedUp; write?: string } | "already">();
  const card = useRef<HTMLDivElement>(null);
  // Once they've signed up, the page's heading, which asks them to, goes: the thanks is the heading then.
  const signedUp = typeof after === "object";

  // The button pressed has gone with the form, so the window jumps to what took its place, at its top under the
  // header, as a new page would open: a glide up the length of the form is a distraction, and stalls as the page
  // shortens under it. It's focused, for a screen reader to read from there.
  useEffect(() => {
    if (!after) return;
    card.current!.scrollIntoView({ block: "start", behavior: "instant" });
    card.current!.focus({ preventScroll: true });
  }, [after]);

  return (
    <section className={`${m("band band-deep")} ${styles.signUp}`}>
      <div className={`container ${m("stack-loose")} ${styles.narrow}`}>
        <div className={m("stack-tight")}>
          <p>
            <Link className={m("inline-link")} href={PAUSECON_PATH}>
              {copy.back}
            </Link>
          </p>
          {!signedUp && (
            <>
              <h1 className={m("heading")}>{copy.title}</h1>
              <p className={m("prose")}>
                {copy.when} {copy.closes}
              </p>
            </>
          )}
        </div>

        <div ref={card} className={styles.card} tabIndex={-1}>
          {!open ? (
            <div className={m("signup")}>
              <p>{copy.notOpen}</p>
            </div>
          ) : after === "already" ? (
            <SignUpAlready />
          ) : after ? (
            <SignUpDone result={after.result} write={after.write} />
          ) : (
            <SignUpForm
              bedsOpen={bedsOpen}
              turnstileSiteKey={turnstileSiteKey}
              signUp={signUp}
              onSignedUp={(result, constituent) =>
                setAfter({ result, write: lobbyCampaign && constituent && filledFormPath(lobbyCampaign, constituent) })
              }
              onAlready={() => setAfter("already")}
            />
          )}
        </div>
      </div>
    </section>
  );
}
