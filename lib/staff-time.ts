import { now } from "./now";
import { hasSeveralTimeZones, localeOf, type Organisation } from "./organisations";
import { staffVocabulary } from "./staff-vocabulary";

// Every time on the staff pages, and in their emails, is in the
// organisation's time zone, where its people are, and written its country's
// way (lib/organisations.ts): "16 Oct 2026, 10:34" in the UK, "Oct 16, 2026,
// 10:34 AM PT" in the US, whose times say their zone as it has several. An
// event's are in its own zone, given as `timeZone`, which a time names
// where it isn't the organisation's: "10:00 GMT-4", "10:00 AM EDT".

/** An event's own time zone, as a time is given one, or none, for the organisation's: as Luma names it, or null where it isn't known. */
type EventZone = string | null | undefined;

/** `at` in `timeZone`, the organisation's unless given, as its country writes the parts `options` name. */
function written(
  at: Date,
  organisation: Organisation,
  options: Intl.DateTimeFormatOptions,
  timeZone?: EventZone,
): string {
  return new Date(at).toLocaleString(localeOf(organisation), {
    ...options,
    timeZone: timeZone ?? organisation.timeZone,
  });
}

/**
 * A day as the organisation's country writes it, "3 Nov 2026", read in
 * `timeZone`; without its year where that's `unsaidYear`, "3 Nov".
 */
function dateIn(at: Date, timeZone: string, organisation: Organisation, unsaidYear: string | undefined): string {
  const locale = localeOf(organisation);
  const year = at.toLocaleDateString(locale, { year: "numeric", timeZone });
  return at.toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    ...(year !== unsaidYear && { year: "numeric" }),
    timeZone,
  });
}

/**
 * The day something happened, for a heading over that day's runs: "3 Nov
 * 2026". With `unsaidYear`, as a list under that year's heading says it:
 * "3 Nov", for a day in it. The day is the organisation's, or in
 * `timeZone`, an event's own, when given.
 */
export function staffDate(at: Date, organisation: Organisation, unsaidYear?: string, timeZone?: EventZone): string {
  return dateIn(new Date(at), timeZone ?? organisation.timeZone, organisation, unsaidYear);
}

/**
 * A day alone, as yyyy-mm-dd, as staffDate writes one: the day it names,
 * whatever the organisation's zone. Of a moment in full, its day in UTC.
 */
export function staffDateOfDay(day: string, organisation: Organisation, unsaidYear?: string): string {
  return dateIn(new Date(`${day.slice(0, 10)}T12:00:00Z`), "UTC", organisation, unsaidYear);
}

/**
 * How long we've known someone: from `first` to `last`, as staff dates, the
 * year said once if both are in it, or one day if they're the same, or the
 * one there is; undefined for neither. With `unsaidYear`, the last day's
 * year goes unsaid too where it's that one.
 */
export function staffDateSpan(
  first: Date | null,
  last: Date | null,
  organisation: Organisation,
  unsaidYear?: string,
): string | undefined {
  const days = [first, last].filter((at): at is Date => Boolean(at));
  const [from, to] = [...new Set(days.map((at) => staffDate(at, organisation)))];
  if (!from) return undefined;
  if (!to) return staffDate(days[0], organisation, unsaidYear);
  const lastYear = written(days[1], organisation, { year: "numeric" });
  return `${staffDate(days[0], organisation, lastYear)} – ${staffDate(days[1], organisation, unsaidYear)}`;
}

/**
 * When something happened, for the staff pages: the day as staffDate says
 * it, and the time to the minute. "16 Oct 2026, 10:34". In `timeZone`, an
 * event's own, when given.
 */
export function staffTime(at: Date, organisation: Organisation, timeZone?: EventZone): string {
  return `${staffDate(at, organisation, undefined, timeZone)}, ${staffClock(at, organisation, timeZone)}`;
}

/** A date as staffDate or staffTime writes it in either country's way, wherever it is in some words. */
const DATE_IN_WORDS =
  /\d{1,2} [A-Z][a-z]+ \d{4}(?:, \d{2}:\d{2}(?: [A-Z]{2,5}(?:[+-]\d{1,2})?)?)?|[A-Z][a-z]+ \d{1,2}, \d{4}(?:, \d{1,2}:\d{2} [AP]M(?: [A-Z]{2,5}(?:[+-]\d{1,2})?)?)?/g;

/**
 * Words with each date in them held together, so a line that wraps never
 * breaks inside one: the date's spaces are no-break spaces. For a date in
 * a sentence in a table's cell; a date on its own there is a When
 * (ui/When.tsx).
 */
export function datesHeldTogether(words: string): string {
  return words.replace(DATE_IN_WORDS, (date) => date.replaceAll(" ", "\u00a0"));
}

/**
 * The time of day, to the minute, for a row under a heading that gives the
 * day: "10:34" where the country's clock has 24 hours, "10:34 AM" where it
 * has 12, and with its zone where the country has several, "10:34 AM PT".
 * In `timeZone`, an event's own, when given, which it names where that
 * isn't the organisation's, as precisely as the clocks there say it:
 * "10:00 GMT-4", "10:00 AM EDT". The space before AM is a plain one,
 * whichever kind the server's or the browser's Intl writes, so both write a
 * time the same.
 */
export function staffClock(at: Date, organisation: Organisation, timeZone?: EventZone): string {
  const locale = localeOf(organisation);
  const twelveHours = new Intl.DateTimeFormat(locale, { hour: "numeric" }).resolvedOptions().hourCycle === "h12";
  const zoneName =
    timeZone && timeZone !== organisation.timeZone
      ? "short"
      : hasSeveralTimeZones(organisation)
        ? "shortGeneric"
        : undefined;
  return written(
    at,
    organisation,
    {
      ...(twelveHours ? { hour: "numeric" } : { hour: "2-digit", hourCycle: "h23" }),
      minute: "2-digit",
      ...(zoneName && { timeZoneName: zoneName }),
    },
    timeZone,
  ).replaceAll("\u202f", " ");
}

/**
 * The name of `timeZone` at `at`, as an organisation's country says one
 * beside a time: the zone alone where the country has several, "PT", and
 * elsewhere as the clocks there say it that day, "GMT" or "BST".
 */
export function zoneName(at: Date, organisation: Organisation, timeZone: string): string {
  const named = new Intl.DateTimeFormat(localeOf(organisation), {
    hour: "numeric",
    timeZone,
    timeZoneName: hasSeveralTimeZones(organisation) ? "shortGeneric" : "short",
  }).formatToParts(new Date(at));
  return named.find((part) => part.type === "timeZoneName")!.value;
}

/** The day as a heading reads it: weekday, day and month. "Friday 16 October". */
export function staffDay(at: Date, organisation: Organisation): string {
  return written(at, organisation, { weekday: "long", day: "numeric", month: "long" });
}

/** A moment's day, as yyyy-mm-dd, hour and minute, in an organisation's zone: what a mailing's When says. */
export type DayTime = { day: string; hour: number; minute: number };

/** The day, as yyyy-mm-dd, the hour and the minute of a moment, in a time zone. */
function dayTimeIn(at: Date, timeZone: string): DayTime {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(at))
      .map((part) => [part.type, part.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

/** The day, as yyyy-mm-dd, the hour and the minute, in the organisation's zone, of a moment. */
export function staffDayTime(at: Date, organisation: Organisation): DayTime {
  return dayTimeIn(at, organisation.timeZone);
}

/** Today, as yyyy-mm-dd, in the organisation's zone, by the site's clock (lib/now.ts). */
export function staffToday(organisation: Organisation): string {
  return staffDayTime(now(), organisation).day;
}

/** A day and time as the moment it would be were its zone UTC. */
const asUtc = ({ day, hour, minute }: DayTime) =>
  Date.parse(`${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);

/**
 * The moment that's `hour`:`minute` on `day` (yyyy-mm-dd) in the
 * organisation's zone. The zone's distance from UTC is read at that time
 * of day in UTC, then again at the moment that gives, as the two differ
 * within some hours of a clock change. A time the clocks skip is the
 * moment that long before the change.
 */
export function staffMoment(day: string, hour: number, minute: number, organisation: Organisation): Date {
  const guess = asUtc({ day, hour, minute });
  const ahead = (at: number) => asUtc(dayTimeIn(new Date(at), organisation.timeZone)) - at;
  const first = guess - ahead(guess);
  const second = guess - ahead(first);
  return new Date(second + ahead(second) === guess ? second : first);
}

/**
 * When the sending runs: at these minutes past every hour, all night too
 * (netlify/functions/send-mailings, whose test checks its schedule says the
 * same). Every organisation's hours start when UTC's do, their zones being
 * whole hours from it, so its runs are at the same minutes.
 */
export const SENDING = { minutes: [3, 18, 33, 48] } as const;

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** The moment a mailing due at `at` goes: the first run of the sending at or after it. */
export function sendsAt(at: Date): Date {
  const time = new Date(at).getTime();
  const hour = Math.floor(time / HOUR) * HOUR;
  const minute = SENDING.minutes.find((m) => hour + m * MINUTE >= time);
  return new Date(minute === undefined ? hour + HOUR + SENDING.minutes[0] * MINUTE : hour + minute * MINUTE);
}

/** When a mailing due at `at` goes, in the organisation's zone: "Thursday 30 October at 09:18", or `short`, "Thu 30 Oct at 09:18". */
export function staffWhen(at: Date, organisation: Organisation, length: "long" | "short" = "long"): string {
  const sends = sendsAt(at);
  const day = written(sends, organisation, { weekday: length, day: "numeric", month: length });
  return `${day} at ${staffClock(sends, organisation)}`;
}

/** The same, short, for a list's row: "Fri 30 Oct, 09:18". */
export function staffWhenShort(at: Date, organisation: Organisation): string {
  const sends = sendsAt(at);
  const day = written(sends, organisation, { weekday: "short", day: "numeric", month: "short" });
  return `${day}, ${staffClock(sends, organisation)}`;
}

/**
 * When something starts, in the organisation's zone, or in `timeZone`, an
 * event's own, when given, for an email: "Fri 30 Oct 2026, 19:00".
 */
export function staffStart(at: Date, organisation: Organisation, timeZone?: EventZone): string {
  const weekday = written(at, organisation, { weekday: "short" }, timeZone);
  return `${weekday} ${staffDate(at, organisation, undefined, timeZone)}, ${staffClock(at, organisation, timeZone)}`;
}

/** How close to a run of the sending is too close for a mailing to go on it. */
const TOO_SOON = 5 * MINUTE;

/**
 * The first run of the sending a mailing can be due at: one at least
 * TOO_SOON away, so at 15:15 it's 15:33. By the site's clock (lib/now.ts),
 * so in a fixture build a page rendered ahead of time offers the times the
 * browser does.
 */
export function earliestRun(): Date {
  return sendsAt(new Date(now().getTime() + TOO_SOON));
}

/** `time`, unless it's sooner than `earliest`, the first a mailing can go at, when it's that. */
export function notTooSoon(time: DayTime, earliest: DayTime): DayTime {
  const at = (t: DayTime) => `${t.day} ${String(t.hour * 60 + t.minute).padStart(4, "0")}`;
  return at(time) < at(earliest) ? earliest : time;
}

/**
 * How long from `from` till `at`, in words (staffVocabulary.dueIn): "in 40
 * minutes", up to an hour, rounded up; "in 5 hours", up to two days; then
 * "in 3 days", each to the nearest. Once `at` has come, that it's due.
 */
export function dueIn(at: Date, from: Date): string {
  const words = staffVocabulary.dueIn;
  const minutes = Math.ceil((at.getTime() - from.getTime()) / 60_000);
  if (minutes <= 0) return words.now;
  if (minutes < 60) return words.minutes(minutes);
  if (minutes < 48 * 60) return words.hours(Math.round(minutes / 60));
  return words.days(Math.round(minutes / (24 * 60)));
}
