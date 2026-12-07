import "server-only";
import { eventsCopy } from "@/lib/events/copy";
import { eventsFilterProblems } from "@/lib/events/filter-problems.server";
import { EVENTS_LIST, eventsSearch } from "@/lib/events/list-search";
import type { SavedListPage } from "@/lib/server/saved-lists.server";

/** The events' list, as its page opens it (openSavedList). */
export const eventsSavedList = {
  list: EVENTS_LIST,
  parse: eventsSearch,
  problems: eventsFilterProblems,
  title: eventsCopy.events.title,
} satisfies SavedListPage<ReturnType<typeof eventsSearch>>;
