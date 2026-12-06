"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PAUSECON_PATH } from "@/lib/conferences/pausecon-london-2027";
import type { NightsOpened, NightsResult } from "@/lib/conferences/pausecon-nights";
import { pauseConNightsCopy as copy } from "@/lib/content/pausecon-nights";
import { pauseConSignupCopy } from "@/lib/content/pausecon-signup";
import { m } from "../../_components/classes";
import NightsForm, { type NightsAfter } from "./NightsForm";
import { sendPauseConNights } from "./nights";
import styles from "./pausecon.module.css";

/**
 * PauseCon London 2027's nights page, for someone whose bed is approved,
 * by the link `token` from their email: a link back to the conference's
 * page, the title, and by their name, that we have a bed for them; then the
 * form (NightsForm). Once it's sent, the organisers' thanks takes its place.
 * A link used already says to email us about a change, and one that's no
 * one's says to check it. `send` sends the form: the site's own route
 * unless a test or the gallery gives one.
 */
export default function PauseConNights({
  token,
  opened,
  send = sendPauseConNights,
}: {
  token: string;
  opened: NightsOpened;
  send?: (input: unknown) => Promise<NightsResult>;
}) {
  const [after, setAfter] = useState<NightsAfter | undefined>(typeof opened === "string" ? opened : undefined);
  const card = useRef<HTMLDivElement>(null);
  const sentNow = useRef(false);

  // Once sent, what took the form's place is brought into view and focused, as a new page would open.
  useEffect(() => {
    if (!sentNow.current) return;
    card.current!.scrollIntoView({ block: "start", behavior: "instant" });
    card.current!.focus({ preventScroll: true });
  }, [after]);

  return (
    <section className={`${m("band band-deep")} ${styles.signUp}`}>
      <div className={`container ${m("stack-loose")} ${styles.narrow}`}>
        <div className={m("stack-tight")}>
          <p>
            <Link className={m("inline-link")} href={PAUSECON_PATH}>
              {pauseConSignupCopy.back}
            </Link>
          </p>
          <h1 className={m("heading")}>{copy.title}</h1>
          {typeof opened === "object" && !after && <p className={m("prose")}>{copy.hello(opened.name)}</p>}
        </div>

        <div ref={card} className={styles.card} tabIndex={-1}>
          {after === "done" ? (
            <div className={m("signup")}>
              <div className={styles.doneHead}>
                <span className={styles.doneTick} aria-hidden="true" />
                <h2 className={styles.doneTitle}>{copy.done}</h2>
              </div>
            </div>
          ) : after ? (
            <div className={m("signup")}>
              <h2 className={m("subheading")}>{copy[after].title}</h2>
              <p>
                {copy[after].body}{" "}
                <a className={m("text-link")} href={`mailto:${copy.confirm.email}`}>
                  {copy.confirm.email}
                </a>
                .
              </p>
            </div>
          ) : (
            typeof opened === "object" && (
              <NightsForm
                token={token}
                offered={opened.offered}
                send={send}
                onAfter={(next) => {
                  sentNow.current = true;
                  setAfter(next);
                }}
              />
            )
          )}
        </div>
      </div>
    </section>
  );
}
