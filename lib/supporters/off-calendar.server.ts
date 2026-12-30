import "server-only";
import { config } from "@/lib/server/config.server";
import { orFallback } from "@/lib/server/outside-services/fallback.server";
import { removeCalendarContact } from "@/lib/server/outside-services/luma-calendar.server";
import { note } from "@/lib/server/problems.server";
import { normaliseAddress, offCalendarFor, type CalendarOptOut } from "./opt-outs.server";
import { supporterProblems } from "./problems-copy";

// Taking someone off our Luma calendar when they opt out of what it sends:
// from the contact preferences page, a reply, staff's opt-out or a bounce,
// and the Luma import's pass over the calendar's contacts.

/** The live calendar, which only the live site changes; a fixture build's is fake. */
const mayChangeLuma = (): boolean => config.production || config.fixtures;

/**
 * Takes the address off our Luma calendar, if this build may, for the full
 * pass over the calendar's contacts, which still lists it (stillOnCalendar).
 * Luma failing is reported, not thrown: on the pass's run, as the person is
 * still on the calendar, and where they opted out with us, Luma failed to
 * take them off then too.
 */
export async function offCalendar(address: string): Promise<void> {
  if (!mayChangeLuma()) return;
  await orFallback(supporterProblems.lumaRemoveFailed(), undefined, () => removeCalendarContact(address));
}

/**
 * Takes the address off our Luma calendar, if this build may, as an opt-out
 * is kept. A failure is only logged: the next full pass over the calendar's
 * contacts, within the hour, tries again and reports it if that fails too
 * (offCalendar), so a short outage at Luma tells no one.
 */
async function offCalendarNow(address: string): Promise<void> {
  if (!mayChangeLuma()) return;
  try {
    await removeCalendarContact(address);
  } catch (error) {
    note(supporterProblems.lumaRemoveFailed().what, error);
  }
}

/**
 * Takes off our Luma calendar each address of `optOuts`, just recorded,
 * whose opt-out does (offCalendarFor), once each. Every path that records
 * one a person or staff made calls it, once it's kept. What CiviCRM stops,
 * by its flags or its check before a broadcast, waits for the next pass
 * over the calendar's contacts (stillOnCalendar).
 */
export async function offCalendarAfter(optOuts: CalendarOptOut[]): Promise<void> {
  const addresses = new Set(optOuts.filter(offCalendarFor).map((optOut) => normaliseAddress(optOut.address)));
  for (const address of addresses) await offCalendarNow(address);
}
