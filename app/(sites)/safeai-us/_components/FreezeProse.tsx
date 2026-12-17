import type { ReactNode } from "react";
import { m } from "../../_components/classes";
import styles from "./FreezeProse.module.css";

/** A plain page of Safe AI Alliance US's, a reading column wide in a band of its own under its header: its 404 and its contact preferences page. */
export default function FreezeProse({ children }: { children: ReactNode }) {
  return (
    <main id="main" className={`${m("band")} ${styles.column}`}>
      <div className={`container ${m("stack")}`}>{children}</div>
    </main>
  );
}
