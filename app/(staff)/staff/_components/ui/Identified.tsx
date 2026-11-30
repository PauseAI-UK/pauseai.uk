import type { ReactNode } from "react";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import styles from "./Identified.module.css";

/**
 * A form's title field, and close under it the identifier it gives the
 * thing, its slug in its address, which never changes once it's made: a
 * new one's as it's typed, or a saved one's own. Nothing under it till
 * there's one.
 */
export default function Identified({ slug, children }: { slug: string | undefined; children: ReactNode }) {
  return (
    <div className={styles.titled}>
      {children}
      {slug && (
        <p className={styles.slug}>
          <span>{staffVocabulary.identifier}</span> <code>{slug}</code>
        </p>
      )}
    </div>
  );
}
