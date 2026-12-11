import styles from "./pausecon.module.css";

/**
 * A date as a calendar's page has it, beside its events: "Sat", a big 27,
 * "Feb", from the date in full ("Saturday 27 February"). The group it's in
 * says the date in full, so a screen reader passes this by.
 */
export default function DateBlock({ when }: { when: string }) {
  const [weekday, date, month] = when.split(" ");
  return (
    <span className={styles.dateBlock} aria-hidden="true">
      <span className={styles.dateWeekday}>{weekday.slice(0, 3)}</span>
      <span className={styles.dateNumber}>{date}</span>
      <span className={styles.dateMonth}>{month.slice(0, 3)}</span>
    </span>
  );
}
