import "server-only";
import type { Params } from "@/lib/list-params";
import { unknownValues } from "@/lib/server/stored-filters.server";
import { DASHBOARD_WINDOWS } from "@/lib/time-windows";
import { eventsCopy } from "./copy";
import { EVENTS_LIST } from "./list-search";
import { NO_OWNER, ONLINE } from "./list-terms";
import { eventChoices } from "./staff-events-list.server";

/**
 * What a saved filter of the events list names that the site no longer
 * knows, each value as "<parameter>=<value>"
 * (lib/server/stored-filters.server.ts): none, for one that can be run as it
 * was chosen.
 */
export async function eventsFilterProblems(filter: { params: Params }): Promise<string[]> {
  const { staff, tags, cities } = await eventChoices();
  return unknownValues(EVENTS_LIST, filter.params, {
    q: "any",
    owner: [NO_OWNER, ...staff],
    tag: tags,
    place: [ONLINE, ...cities],
    removed: Object.keys(eventsCopy.events.filters.removed),
    held: DASHBOARD_WINDOWS.map(String),
  });
}
