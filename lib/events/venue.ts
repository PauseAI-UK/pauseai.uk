// Where an event is, as the staff events pages say it, as Luma's own event
// page does: the venue and its city, or Online.
import type { StaffEvent } from "./staff-events-list.server";
import { eventsCopy } from "./copy";
import { heldHow, ONLINE_TAG } from "./tags";

/** An event as where it is is worked out from it. */
export type EventWhere = Pick<StaffEvent, "name" | "venue" | "city" | "tags" | "locationType">;

/** Whether an event is held online: tagged so, or, with no city, Luma or its name says so. */
export function heldOnline(event: EventWhere): boolean {
  if (event.tags.includes(ONLINE_TAG)) return true;
  return !event.city && heldHow({ ...event, locationType: event.locationType ?? "unknown" }) === "online";
}

/** Whether a venue's name already ends in its city: is it, or ends ", <city>". */
function endsInCity(venue: string, city: string): boolean {
  const [name, last] = [venue.toLowerCase(), city.toLowerCase()];
  return name === last || name.endsWith(`, ${last}`);
}

/**
 * Where an event is, in words: its venue and city, "The Oxford Blue,
 * Oxford", the city once where the venue's name ends in it ("Parliament
 * Square, London", "Bristol"); either alone, if Luma has only one; Online,
 * for one held online with neither; or null, with nothing to say.
 */
export function eventVenue(event: EventWhere): string | null {
  const { venue, city } = event;
  if (venue && city && !endsInCity(venue, city)) return `${venue}, ${city}`;
  return venue || city || (heldOnline(event) ? eventsCopy.events.online : null);
}
