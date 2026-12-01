import styles from "./Badge.module.css";

/**
 * A count or a word in a small pill, bold: orange for what's yours, or a
 * tab set apart; grey for what's someone else's. `label` says what it
 * means to a screen reader, in place of what it shows.
 */
export default function Badge({
  tone = "orange",
  label,
  children,
}: {
  tone?: "orange" | "grey";
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={styles.badge} data-tone={tone} aria-label={label} role={label ? "img" : undefined}>
      {children}
    </span>
  );
}
