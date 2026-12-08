import type { ReactNode } from "react";
import Link from "next/link";
import styles from "./BackLink.module.css";

/** A small link back to the page before, above a page's heading, with an arrow pointing back. */
export default function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className={styles.back} href={href}>
      <span aria-hidden="true">← </span>
      {children}
    </Link>
  );
}
