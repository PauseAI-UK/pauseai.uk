import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./ToolPage.module.css";

/**
 * A volunteer tool's page: a link back to the tools, its title, a line about
 * it, then the tool. A tool that's its site's only one has no list to go back
 * to (`only`).
 */
export default function ToolPage({
  title,
  lede,
  only = false,
  children,
}: {
  title: string;
  lede: ReactNode;
  only?: boolean;
  children: ReactNode;
}) {
  return (
    <main id="main" className={styles.page}>
      <div className="container">
        {!only && (
          <Link href="/tools" className={styles.back}>
            ← All tools
          </Link>
        )}
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.lede}>{lede}</p>
        {children}
      </div>
    </main>
  );
}
