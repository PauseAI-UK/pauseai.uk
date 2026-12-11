import { localeOf, type Organisation } from "./organisations";
import { staffDayTime } from "./staff-time";

/** A heading of a list, and its items in order. */
export type DatedGroup<T> = { key: string; heading: string; items: T[] };

/** The month, "yyyy-mm", eleven months before `month`'s. */
function elevenBefore(month: string): string {
  const months = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 - 11;
  return `${Math.floor(months / 12)}-${String((months % 12) + 1).padStart(2, "0")}`;
}

/**
 * Things that happened, newest first, under their month for the twelve
 * months to `now`'s, and under their year before that, by `when`, an ISO
 * string: a time, or a day alone. A month or year with none has no heading.
 * Days are the organisation's zone's, as staffDate reads them, and a
 * month's heading as its country writes one. Those with no time, an empty
 * string, go last under an empty heading.
 */
export function monthsAndYears<T>(
  items: readonly T[],
  when: (item: T) => string,
  now: Date,
  organisation: Organisation,
): DatedGroup<T>[] {
  const months = elevenBefore(staffDayTime(now, organisation).day.slice(0, 7));
  const groups: DatedGroup<T>[] = [];
  // A day alone is its own day, whatever the zone; a time is its day there.
  const monthOf = (at: string) =>
    at && (at.length === 10 ? at : staffDayTime(new Date(at), organisation).day).slice(0, 7);
  // By month first, as a time early in a day is the month before's in a zone behind UTC, then newest first.
  const dated = items
    .map((item) => ({ item, at: when(item), month: monthOf(when(item)) }))
    .sort((a, b) => b.month.localeCompare(a.month) || b.at.localeCompare(a.at));
  for (const { item, month } of dated) {
    const byMonth = month >= months;
    const key = byMonth ? month : month.slice(0, 4);
    const heading = byMonth
      ? new Date(`${month}-15T12:00:00Z`).toLocaleDateString(localeOf(organisation), {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })
      : key;
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, heading, items: [item] });
  }
  return groups;
}
