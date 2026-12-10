import { isSlug } from "@/lib/slugs";
import { localeOf, type Organisation } from "@/lib/organisations";
import { staffClock, staffDateSpan, staffDayTime } from "@/lib/staff-time";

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

/** A night as the staff pages say it, the organisation's country's way: "Fri 26 Feb". */
export function nightWords(night: string, organisation: Organisation): string {
  return nightDate(night).toLocaleDateString(localeOf(organisation), {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

/** A night's weekday and its day of the month, each alone, for a strip of nights: "Fri" and "26". */
export function nightParts(night: string, organisation: Organisation): { weekday: string; day: string } {
  const date = nightDate(night);
  return {
    weekday: date.toLocaleDateString(localeOf(organisation), { weekday: "short", timeZone: "UTC" }),
    day: String(date.getUTCDate()),
  };
}

/**
 * Some nights, in order, as the staff pages say them: every one of them,
 * "Fri 26 Feb, Sat 27 Feb, Sun 28 Feb", never a range, which reads as
 * the days someone arrives and leaves.
 */
export function nightList(nights: readonly string[], organisation: Organisation): string {
  return nights.map((night) => nightWords(night, organisation)).join(", ");
}

/**
 * Some nights, in order, as their days of the month, each month named
 * once after its last: "4, 5, 6, 7, 8 Mar", "26, 27, 28 Feb, 1, 2 Mar".
 */
export function nightDays(nights: readonly string[], organisation: Organisation): string {
  const months: { month: string; days: number[] }[] = [];
  for (const night of nights) {
    const date = nightDate(night);
    const month = date.toLocaleDateString(localeOf(organisation), { month: "short", timeZone: "UTC" });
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
export function daysSpanned(first: Date, last: Date, organisation: Organisation): string {
  return staffDateSpan(first, last, organisation)!;
}

/**
 * When one of a conference's events starts, in the organisation's zone, as
 * short as tells it from the rest, whose dates the conference's own say:
 * its weekday and its time, "Sat" and "10:00".
 */
export function eventSlotParts(startAt: Date, organisation: Organisation): { weekday: string; time: string } {
  const weekday = new Date(startAt).toLocaleDateString(localeOf(organisation), {
    weekday: "short",
    timeZone: organisation.timeZone,
  });
  return { weekday, time: staffClock(startAt, organisation) };
}

/** The same, as words: "Sat 10:00". */
export function eventSlot(startAt: Date, organisation: Organisation): string {
  const { weekday, time } = eventSlotParts(startAt, organisation);
  return `${weekday} ${time}`;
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
 * before, to the night of its last, each day being the organisation's zone's. With them,
 * any of `kept`, the nights it offers already, that its events no longer
 * span. In order, and none with neither.
 */
export function nightsToOffer(starts: Date[], kept: string[], organisation: Organisation): string[] {
  const days = starts.map((start) => staffDayTime(start, organisation).day).sort();
  const nights = new Set(kept);
  if (days.length > 0) {
    const last = nightDate(days[days.length - 1]).getTime();
    for (let night = nightDate(days[0]).getTime() - 86_400_000; night <= last; night += 86_400_000)
      nights.add(new Date(night).toISOString().slice(0, 10));
  }
  return [...nights].sort();
}
