"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { staffClock, staffDate, staffDateOfDay, staffTime } from "@/lib/staff-time";
import styles from "./When.module.css";

/**
 * When something happened, as every date and time drawn on its own on a
 * staff page is: in the zone of the organisation whose page it's on, its
 * country's way (lib/staff-time.ts), and on one line however narrow its
 * place. The day and the time, "16 Oct 2026, 10:34"; the `day` alone, "16
 * Oct 2026", without its year where that's `unsaidYear`; or the `clock`
 * alone, "10:34". An event's is in its own `timeZone`. An `at` with no time
 * to it, as yyyy-mm-dd, is that day in any zone. A date within a sentence
 * is staff-time's, as the sentence is one string.
 */
export default function When({
  at,
  show = "moment",
  timeZone,
  unsaidYear,
}: {
  at: Date | string;
  show?: "moment" | "day" | "clock";
  timeZone?: string | null;
  unsaidYear?: string;
}) {
  const organisation = useOrganisation();
  if (typeof at === "string") {
    return (
      <time dateTime={at.slice(0, 10)} className={styles.when}>
        {staffDateOfDay(at, organisation, unsaidYear)}
      </time>
    );
  }
  const words = {
    moment: () => staffTime(at, organisation, timeZone),
    day: () => staffDate(at, organisation, unsaidYear, timeZone),
    clock: () => staffClock(at, organisation, timeZone),
  };
  return (
    <time dateTime={new Date(at).toISOString()} className={styles.when}>
      {words[show]()}
    </time>
  );
}
