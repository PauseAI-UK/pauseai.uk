"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PAUSECON_PATH, type PauseConDay, type PauseConSignupResult } from "@/lib/conferences/pausecon-london-2027";
import { pauseConSignupCopy as copy } from "@/lib/content/pausecon-signup";
import { m } from "../../_components/classes";
import SignUpAlready from "./SignUpAlready";
import SignUpDone from "./SignUpDone";
import SignUpForm, { type PauseConSignedUp } from "./SignUpForm";
import { sendPauseConSignUp } from "./sign-up";
import styles from "./pausecon.module.css";

/**
 * PauseCon London 2027's sign-up page: a link back to the conference's
 * page, for more about it, over the form, a card for each of its parts. Once the form is sent, what
 * became of each day takes its place, or that the email has signed up
 * already. Not `open`, before staff have set the conference up, it says
 * only that. `signUp` sends the form: the site's own route unless a test
 * or the gallery gives one.
 */
export default function PauseConSignUp({
  open,
  ticked,
  turnstileSiteKey,
  signUp = sendPauseConSignUp,
}: {
  open: boolean;
  /** The days ticked as the form opens (SignUpForm). */
  ticked?: PauseConDay[];
  turnstileSiteKey?: string;
  signUp?: (input: unknown) => Promise<PauseConSignupResult>;
}) {
  const [after, setAfter] = useState<PauseConSignedUp | "already">();
  const card = useRef<HTMLDivElement>(null);

  // The button pressed has gone with the form, so what took its place is scrolled to the top of the window,
  // under the header, and focused, for a screen reader to read from there.
  useEffect(() => {
    if (!after) return;
    const instant = matchMedia("(prefers-reduced-motion: reduce)").matches;
    card.current!.scrollIntoView({ block: "start", behavior: instant ? "instant" : "smooth" });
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
          <h1 className={m("heading")}>{copy.title}</h1>
          <p className={m("prose")}>
            {copy.when} {copy.closes}
          </p>
        </div>

        <div ref={card} className={styles.card} tabIndex={-1}>
          {!open ? (
            <div className={m("signup")}>
              <p>{copy.notOpen}</p>
            </div>
          ) : after === "already" ? (
            <SignUpAlready />
          ) : after ? (
            <SignUpDone result={after} />
          ) : (
            <SignUpForm
              ticked={ticked}
              turnstileSiteKey={turnstileSiteKey}
              signUp={signUp}
              onSignedUp={setAfter}
              onAlready={() => setAfter("already")}
            />
          )}
        </div>
      </div>
    </section>
  );
}
