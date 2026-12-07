import type { ReactNode } from "react";
import styles from "./Dev.module.css";

/** The look of what only a fixture build shows (Dev.module.css): a box's class, with its own room and layout added. */
export const devClass = styles.dev;

/**
 * Development only: a small link in the development colour, hatched, as
 * the dev login's box is, for a row of a list.
 */
export function DevLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className={`${styles.dev} ${styles.link}`} href={href}>
      {children}
    </a>
  );
}
