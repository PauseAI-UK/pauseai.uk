import { isSlug } from "@/lib/slugs";
import { londonDayTime, staffClock, staffDate } from "@/lib/staff-time";

// A conference: a named group of our Luma events that people sign up for
// together, which can offer beds for some nights. What its form and pages
// work out from its events and nights, with no database.

/** What staff give a conference: its name, the nights it offers beds for, as yyyy-mm-dd, and its events by Luma's IDs. */
export type ConferenceFields = { name: string; nights: string[]; events: string[] };

/** Where someone's request for a bed stands: waiting for staff to decide, or what they decided. */
export const BED_STATES = ["waiting", "approved", "declined"] as const;
export type BedState = (typeof BED_STATES)[number];

/** The words in a conference's address the code's own pages there have, which no conference takes. */
const CODE_PAGES = ["new"];

/** Whether `slug` can be a conference's: a slug (isSlug), as the conferences table holds, and no page of the code's. */
export function isConferenceSlug(slug: string): boolean {
  return isSlug(slug) && !CODE_PAGES.includes(slug);
}

/** A conference's public page, at the top of the site under its slug. */
export function conferencePath(conference: { slug: string }): string {
  return `/${conference.slug}`;
}

/** A night, yyyy-mm-dd, as a moment in the middle of its day, for the staff pages' dates to word. */
export function nightDate(night: string): Date {
  return new Date(`${night}T12:00:00Z`);
}

/** A night as the staff pages say it: "Fri 26 Feb". */
export function nightWords(night: string): string {
  return nightDate(night).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/**
 * Some nights, in order, as the staff pages say them: every one of them,
 * "Fri 26 Feb, Sat 27 Feb, Sun 28 Feb", never a range, which reads as
 * the days someone arrives and leaves.
 */
export function nightList(nights: readonly string[]): string {
  return nights.map(nightWords).join(", ");
}

/**
 * Some nights, in order, as their days of the month, each month named
 * once after its last: "4, 5, 6, 7, 8 Mar", "26, 27, 28 Feb, 1, 2 Mar".
 */
export function nightDays(nights: readonly string[]): string {
  const months: { month: string; days: number[] }[] = [];
  for (const night of nights) {
    const date = nightDate(night);
    const month = date.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
    const last = months[months.length - 1];
    if (last?.month === month) last.days.push(date.getUTCDate());
    else months.push({ month, days: [date.getUTCDate()] });
  }
  return months.map(({ month, days }) => `${days.join(", ")} ${month}`).join(", ");
}

/**
 * The days a conference's events span, from the day its `first` starts to
 * the day its `last` does, or one day if they're the same, a year they
 * share said once: "27 Feb – 2 Mar 2027".
 */
export function daysSpanned(first: Date, last: Date): string {
  const [from, to] = [staffDate(first), staffDate(last)];
  if (from === to) return to;
  return `${from.endsWith(to.slice(-5)) ? from.slice(0, -5) : from} – ${to}`;
}

/**
 * When one of a conference's events starts, in London, as short as tells
 * it from the rest, whose dates the conference's own say: "Sat 10:00".
 */
export function eventSlot(startAt: Date): string {
  const weekday = new Date(startAt).toLocaleDateString("en-GB", { weekday: "short", timeZone: "Europe/London" });
  return `${weekday} ${staffClock(startAt)}`;
}

/** Whether `night` is a day of the calendar, as yyyy-mm-dd. */
export function isNight(night: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(night)) return false;
  const date = nightDate(night);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(night);
}

/**
 * The nights a conference whose events start at `starts` can offer beds
 * for: from the night before its first day, for those travelling the day
 * before, to the night of its last, each day being London's. With them,
 * any of `kept`, the nights it offers already, that its events no longer
 * span. In order, and none with neither.
 */
export function nightsToOffer(starts: Date[], kept: string[]): string[] {
  const days = starts.map((start) => londonDayTime(start).day).sort();
  const nights = new Set(kept);
  if (days.length > 0) {
    const last = nightDate(days[days.length - 1]).getTime();
    for (let night = nightDate(days[0]).getTime() - 86_400_000; night <= last; night += 86_400_000)
      nights.add(new Date(night).toISOString().slice(0, 10));
  }
  return [...nights].sort();
}
