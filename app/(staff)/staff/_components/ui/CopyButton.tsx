"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import Notice from "./Notice";
import TickIcon from "./TickIcon";
import styles from "./CopyButton.module.css";

/** How long the button says it copied, in milliseconds; the note stays. */
const SAYS_COPIED = 4000;

/**
 * A small button that copies `text` to the clipboard, then for a few
 * seconds says `copied` in place of its label, with a tick, popping in;
 * and a moment later `note`, what to do with it, opens in the page under
 * it, a Notice, so the eye goes from one to the other. The note stays, as
 * it may take a while to act on, till its × closes it, and opens afresh at
 * each copy; a screen reader hears it too. `close` names the ×. If the browser refuses the clipboard,
 * as one does on a page that isn't HTTPS, it says `failed` in place of its label for a few seconds, as it
 * says `copied`, the button red meanwhile. Quiet, as a ghost button, or blue (`primary`), where it's the thing to do next.
 */
export default function CopyButton({
  text,
  label,
  copied,
  note,
  close,
  failed,
  variant = "ghost",
}: {
  text: string;
  label: string;
  copied: string;
  failed: string;
  note?: ReactNode;
  close: string;
  variant?: "ghost" | "primary";
}) {
  // What it says in place of its label for a few seconds after a press: that it copied, or that it couldn't.
  const [said, setSaid] = useState<"copied" | "failed" | null>(null);
  // How many times it has copied: the note's key, so it opens afresh each time.
  const [copies, setCopies] = useState(0);
  const [open, setOpen] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setSaid("failed");
      setTimeout(() => setSaid(null), SAYS_COPIED);
      return;
    }
    setSaid("copied");
    setCopies((n) => n + 1);
    setOpen(true);
    setTimeout(() => setSaid(null), SAYS_COPIED);
  }
  return (
    <span className={styles.copy}>
      <Button
        variant={said === "failed" ? "danger" : variant}
        size="small"
        fit
        type="button"
        onClick={() => void copy()}
      >
        {said === "copied" ? (
          <span className={styles.done}>
            <TickIcon />
            {copied}
          </span>
        ) : said === "failed" ? (
          <span className={styles.done}>{failed}</span>
        ) : (
          label
        )}
      </Button>
      <span role="status" className={styles.status}>
        {open && note && (
          <Notice key={copies} close={close} onClose={() => setOpen(false)}>
            {note}
          </Notice>
        )}
      </span>
    </span>
  );
}
