import { Children, type ReactNode } from "react";
import styles from "./CornerActions.module.css";

/** The look of each of a CornerActions group's buttons, such as Copy, Edit or Watching: a link, a button or a Bubble's trigger. */
export const cornerActionClass = styles.action;

/**
 * What can be done with a record, at the top right of its page (a Band's
 * `corner`, or the trail's), such as Watching, Copy or Edit: one group of
 * small buttons, joined, a thin line between them, each of its `children`
 * in cornerActionClass's look.
 */
export default function CornerActions({ children }: { children: ReactNode }) {
  return (
    <span className={styles.corner}>
      {Children.toArray(children).map((part, i) => (
        <span key={i} className={styles.part}>
          {part}
        </span>
      ))}
    </span>
  );
}
