// Where an event is, as the staff events pages say it: its city, or Online,
// with its local group's tag after it when the city doesn't already name it.
// An event with no city that isn't online is named by its group alone.
import type { StaffEvent } from "./staff-events-list.server";
import { eventsCopy } from "./copy";
import { heldHow, isPlaceTag, ONLINE_TAG, says } from "./tags";

const copy = eventsCopy.events;

/** An event as its place is worked out from it. */
export type EventWhere = Pick<StaffEvent, "name" | "city" | "tags" | "locationType">;

/** Whether an event is held online: tagged so, or, with no city, Luma or its name says so. */
export function heldOnline(event: EventWhere): boolean {
  if (event.tags.includes(ONLINE_TAG)) return true;
  return !event.city && heldHow({ ...event, locationType: event.locationType ?? "unknown" }) === "online";
}

/**
 * Where an event is, in words: "Bristol (West of England)", "London",
 * "Online (Scotland)", "Oxford" for one in person with no city; or null,
 * with nothing to say.
 */
export function eventPlace(event: EventWhere): string | null {
  const where = event.city ?? (heldOnline(event) ? copy.online : null);
  const groups = event.tags.filter((tag) => isPlaceTag(tag) && !(where && says(where, tag)));
  if (!where) return groups.join(", ") || null;
  return groups.length ? copy.placeWithGroups(where, groups.join(", ")) : where;
}
