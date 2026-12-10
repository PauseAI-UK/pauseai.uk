import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { now } from "@/lib/now";
import { findEvents, type EventsFound } from "./list";
import type { EventFilter } from "./list-terms";
import { choicesOf, listEvents, withoutEmails } from "./staff-events-list.server";
import type { EventChoices } from "./list-filters";

// The staff events page (/staff/outreach/events): our events, as
// ./staff-events-list.server.ts lists them, through the list's filters
// (./list.ts). Apart from the events and the filters' choices, which the
// saved filters read for every list, so changing how the list filters
// reaches only its own page.

/**
 * The events page: the events `filter` finds, a page of them, or all of
 * them for lists by a grouping (findEvents), with their hosts, whom the
 * list can search by, but never their emails; every staff account,
 * whom an event can be given to and the Owner filter offers; every tag
 * our events have, for the Tag filter, in alphabetical order; and now.
 */
export async function eventsPage(filter: EventFilter): Promise<EventsFound & EventChoices & { now: Date }> {
  const at = now();
  const events = await listEvents();
  const found = findEvents(events, filter, at, await currentOrganisation());
  return {
    ...found,
    events: found.events.map(withoutEmails),
    ...(await choicesOf(events)),
    now: at,
  };
}
