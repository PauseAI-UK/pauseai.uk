import type { ReactNode } from "react";
import { m } from "./classes";

/**
 * That someone is registered, in a card that takes the form's place: a
 * tick, `title`, and under it `children`, what happens next. Focus lands
 * here once the form has gone, so a screen reader says it first. `large`,
 * for a card that has nothing else in it, sets the tick and the title big,
 * as a heading.
 */
export default function SignupDone({
  title,
  children,
  large = false,
}: {
  title: string;
  children: ReactNode;
  large?: boolean;
}) {
  return (
    <div
      className={m(large ? "share-registered share-registered-large" : "share-registered")}
      tabIndex={-1}
      data-focus-first
    >
      <span className={m("share-registered-mark")}>
        <svg
          className={m("share-icon")}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
      <div>
        <p className={m("share-registered-title")}>{title}</p>
        <p className={m("share-registered-detail")}>{children}</p>
      </div>
    </div>
  );
}
