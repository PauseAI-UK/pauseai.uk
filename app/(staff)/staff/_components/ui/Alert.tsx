import type { ReactNode } from "react";
import styles from "./Alert.module.css";
import Strip from "./Strip";

/**
 * A message on the page that something is wrong, waiting or done, as a
 * strip read out at once (ui/Strip): red for an error, as an alert; amber
 * for something waiting, and green for something just done, as a status.
 * It keeps its own room above and below.
 */
export default function Alert({ tone = "red", children }: { tone?: "amber" | "red" | "green"; children: ReactNode }) {
  return (
    <div className={styles.alert}>
      <Strip tone={tone} announce>
        <span>{children}</span>
      </Strip>
    </div>
  );
}
