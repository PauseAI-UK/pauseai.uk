import "server-only";
import type { Params } from "@/lib/list-params";
import { unknownValues } from "@/lib/server/stored-filters.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { EVENTS_LIST } from "./list-search";
import { NO_OWNER } from "./list-terms";
import { eventChoices } from "./staff-events-list.server";

/**
 * What a saved filter of the events list names that the site no longer
 * knows, each value as "<parameter>=<value>"
 * (lib/server/stored-filters.server.ts): none, for one that can be run as it
 * was chosen.
 */
export async function eventsFilterProblems(filter: { params: Params }): Promise<string[]> {
  const { staff, tags } = await eventChoices();
  return unknownValues(EVENTS_LIST, filter.params, await currentOrganisation(), {
    owner: [NO_OWNER, ...staff],
    tag: tags,
  });
}
