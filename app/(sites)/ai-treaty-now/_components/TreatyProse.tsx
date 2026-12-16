import type { ReactNode } from "react";
import { m } from "../../_components/classes";
import styles from "./TreatyProse.module.css";

/** A plain page of AI Treaty Now's, a reading column wide in a band of its own under its header: its 404 and its contact preferences page. */
export default function TreatyProse({ children }: { children: ReactNode }) {
  return (
    <main id="main" className={`${m("band")} ${styles.column}`}>
      <div className={`container ${m("stack")}`}>{children}</div>
    </main>
  );
}
