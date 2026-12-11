import type { Organisation } from "@/lib/organisations";
import { addDays } from "@/lib/calendar-days";
import { staffMoment, staffDayTime } from "@/lib/staff-time";
import type { Params } from "@/lib/list-params";
import { eventsOf, toGoing, type BroadcastTerms } from "./broadcasts";

// A rolling broadcast keeps adding people: each person its filter finds
// gets it once, a number of days after something they did, until the day it
// ends. What it can count from depends on its filters: each kind of filter
// that has a time for a person says so here, and every broadcast with that
// filter is offered it. When it stops is sendingStopsAt's
// (lib/broadcasts/broadcasts.ts), from its end.

/**
 * What a rolling broadcast's days count from: when they signed up for one
 * of its Event filter's events on Luma, the earliest they're still going by
 * (`luma_guests.registered_at`), or when we first saw them
 * (`supporters.first_seen_at`).
 */
export const AFTER_WHATS = ["event-signup", "first-seen"] as const;
export type AfterWhat = (typeof AFTER_WHATS)[number];

/** How a rolling broadcast adds people: each this many days after what it counts from, until its end. */
export type Rolling = { afterDays: number; afterWhat: AfterWhat; endsAt: Date | null };

/** The most days after that staff can choose: a year. */
export const MOST_AFTER_DAYS = 365;

/** Whether `value` is what a rolling broadcast can count from. */
export function isAfterWhat(value: unknown): value is AfterWhat {
  return AFTER_WHATS.includes(value as AfterWhat);
}

/** Whether a number of days after is one staff can choose: a whole number from none to MOST_AFTER_DAYS. */
export function afterDaysFit(days: unknown): days is number {
  return Number.isInteger(days) && (days as number) >= 0 && (days as number) <= MOST_AFTER_DAYS;
}

/**
 * What a rolling broadcast with these terms and filters can count from, in
 * the order the sentence offers them: when they sign up for its events, for
 * an event message or one with an Event filter; and when we first saw them,
 * always.
 */
export function afterChoices(terms: Pick<BroadcastTerms, "topics">, params: Params): AfterWhat[] {
  return toGoing(terms) || eventsOf(params).length > 0 ? ["event-signup", "first-seen"] : ["first-seen"];
}

/** What a broadcast that starts to keep adding people counts from: an event message from sign-ups, any other from first seen. */
export function firstAfter(terms: Pick<BroadcastTerms, "topics">): AfterWhat {
  return toGoing(terms) ? "event-signup" : "first-seen";
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The end of `day` (yyyy-mm-dd) in the organisation's zone: the moment the next day begins, which a rolling broadcast keeps as its end. */
export function endOfDay(day: string, organisation: Organisation): Date {
  return staffMoment(addDays(day, 1), 0, 0, organisation);
}

/**
 * The day a rolling event message starts with as its last, so it adds no
 * one after its events: the day in the organisation's zone of the last of
 * `events` to start, if that's `today` (yyyy-mm-dd) or after; none for
 * none, or all past.
 */
export function eventsLastDay(events: { startAt: Date }[], today: string, organisation: Organisation): string | null {
  const days = events.map((event) => staffDayTime(event.startAt, organisation).day).sort();
  const last = days.at(-1);
  return last && last >= today ? last : null;
}

/** The day (yyyy-mm-dd) in the organisation's zone that an end kept by endOfDay is the end of. */
export function lastDay(endsAt: Date, organisation: Organisation): string {
  return staffDayTime(new Date(new Date(endsAt).getTime() - 1), organisation).day;
}

/** Whether someone who did what it counts from at `at` is past their days now (`now`). */
export function pastTheirDays(at: Date, afterDays: number, now: Date): boolean {
  return new Date(at).getTime() + afterDays * DAY_MS <= now.getTime();
}
