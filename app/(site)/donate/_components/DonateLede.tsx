"use client";

import { useState, type ReactNode } from "react";
import styles from "./DonateIntro.module.css";

/**
 * Why to give, above the form. On a phone it's cut to three lines, with Read
 * more under them, which opens the rest, so the form comes sooner. Wider, it
 * shows whole and Read more is hidden.
 */
export default function DonateLede({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <p className={open ? styles.lede : `${styles.lede} ${styles.folded}`}>{children}</p>
      {!open && (
        <button type="button" className={styles.readMore} onClick={() => setOpen(true)}>
          ⁂ Read more
        </button>
      )}
    </>
  );
}
