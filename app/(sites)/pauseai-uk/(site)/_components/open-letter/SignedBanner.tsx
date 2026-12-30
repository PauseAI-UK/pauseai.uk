"use client";

import { useEffect } from "react";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import styles from "./OpenLetter.module.css";

/**
 * Thanks someone who has just signed, over the letter's page. The page's
 * address then loses what asked for it, so the address they share, or a
 * reload, doesn't thank anyone again.
 */
export default function SignedBanner() {
  useEffect(() => window.history.replaceState(window.history.state, "", window.location.pathname), []);
  return (
    <div className={styles.signed} role="status">
      <p className="container">{copy.signedNow}</p>
    </div>
  );
}
