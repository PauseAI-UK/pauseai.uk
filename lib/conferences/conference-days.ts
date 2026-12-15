// What a conference's code says of it (ConferenceCode), and which of its
// events is each of its form's days.
import type { SignupEvent } from "./signups";
import type { Organisation } from "@/lib/organisations";
import { staffDayTime } from "@/lib/staff-time";
import type { EmailBoxForm } from "@/lib/supporters/forms";

/**
 * One of a form's days, and which event is its: the one that starts on
 * `on`, yyyy-mm-dd, from `from` and before `before`, hh:mm, by its
 * organisation's clock.
 */
export type ConferenceDay<Day extends string = string> = { key: Day; on: string; from: string; before: string };

/** What a conference's code has. */
export type ConferenceCode<Day extends string = string> = {
  /** Its sign-up form's entries' form, one whose box has words for where it was ticked. */
  form: EmailBoxForm;
  /** Its form's days, each matched to the event on it. */
  days: readonly ConferenceDay<Day>[];
  /** Whether it has a nights form, which the email approving someone's bed links to. */
  nightsForm: boolean;
  /** When its form stops offering beds, as an ISO moment; null for a form that never offers any. */
  bedsClose: string | null;
};

/**
 * Each of `code`'s days' event, from the conference's `events`: the one
 * that starts on it (ConferenceDay), by `organisation`'s clock. Undefined
 * unless every day has one event and no more, as before staff have set the
 * conference up. An event on no day, such as a social the form doesn't
 * offer, is left out.
 */
export function eventsByDay<Day extends string>(
  code: Pick<ConferenceCode<Day>, "days">,
  events: readonly SignupEvent[],
  organisation: Organisation,
): Record<Day, SignupEvent> | undefined {
  const starts = events.map((event) => {
    const { day, hour, minute } = staffDayTime(event.startAt, organisation);
    return { event, day, time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` };
  });
  const found = code.days.map(({ key, on, from, before }) => ({
    key,
    on: starts.filter(({ day, time }) => day === on && time >= from && time < before),
  }));
  if (found.some(({ on }) => on.length !== 1)) return undefined;
  return Object.fromEntries(found.map(({ key, on }) => [key, on[0].event])) as Record<Day, SignupEvent>;
}
