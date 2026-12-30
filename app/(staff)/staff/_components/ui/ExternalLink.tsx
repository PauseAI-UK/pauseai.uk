import type { MouseEventHandler, ReactNode } from "react";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import styles from "./ExternalLink.module.css";

/**
 * A link out of the staff pages, to another site or the public one: it
 * opens in a new tab and sends no referrer, with an arrow after its words
 * that says it leaves, and a description that says so to a screen reader,
 * with no hover, as the arrow says it to the eye. Every link on a staff page that opens a new tab is
 * one (tests/checks/new-tabs.test.ts). `className` gives it another look,
 * such as a button's, the arrow kept. `onClick` is for what else pressing it
 * does, as the tab opens.
 */
export default function ExternalLink({
  href,
  className,
  onClick,
  children,
}: {
  href: string;
  className?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
  children: ReactNode;
}) {
  // A staff page is never left in a new tab: StaffLink goes to it.
  if (href.startsWith("/staff")) throw new Error(`ExternalLink to a staff page, ${href}: use StaffLink`);
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={onClick}
      className={[styles.link, className].filter(Boolean).join(" ")}
      // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- aria-description is ARIA 1.3's, which the rule doesn't know yet
      aria-description={staffVocabulary.opensInNewTab}
    >
      {children}
    </a>
  );
}
