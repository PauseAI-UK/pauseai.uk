import type { Organisation } from "@/lib/organisations";
import { EVENTS_LIST } from "@/lib/events/list-search";
import { filteredName, filterWords } from "@/lib/staff-list-filters";
import { EVENT_FILTERS, type EventChoices } from "@/lib/events/list-filters";
import { EVENT_GROUPINGS } from "@/lib/events/list-terms";
import type { SavedFiltersState } from "@/lib/server/saved-filters.server";
import { eventsSearch, type EventsSearch } from "@/lib/events/list-search";
import { among } from "@/lib/list-params";
import { EventGroups, eventFiltersOf } from "./EventsTable";
import FilterBar from "../ui/FilterBar";
import { savedFiltersProps, type SavedFilterActions } from "../ui/SavedFilters";
import { eventsCopy } from "./copy";

/**
 * What the events list shows, in words: the Past tab and the grouping, if
 * they're on, then its search and filters, as their chips say them. The
 * page's title and a saved filter's name and summary all say it so.
 */
export function eventWords(search: EventsSearch, choices: EventChoices): string[] {
  const copy = eventsCopy.events;
  const past = search.when === "past" ? [copy.tabs.past] : [];
  const [group] = among([search.group], EVENT_GROUPINGS);
  return [
    ...past,
    ...(group ? [copy.group[group]] : []),
    ...filterWords(EVENT_FILTERS(choices), eventFiltersOf(search), "q"),
  ];
}

/** Search and filter the events list, keeping its tab and grouping, with its `saved` filters and its Group by chip. */
export default function EventFilters({
  search,
  choices,
  saved,
  organisation,
}: {
  search: EventsSearch;
  choices: EventChoices;
  saved?: { state: SavedFiltersState; actions: SavedFilterActions };
  organisation: Organisation;
}) {
  return (
    <FilterBar
      path={EVENTS_LIST.path}
      values={eventFiltersOf(search)}
      search={{ name: "q", label: eventsCopy.events.filters.search }}
      filters={EVENT_FILTERS(choices)}
      keep={["when", "group"]}
      saved={
        saved &&
        savedFiltersProps({
          ...saved,
          list: "events",
          values: eventFiltersOf(search),
          path: EVENTS_LIST.path,
          name: filteredName(eventWords(search, choices)),
          summary: (params) => eventWords(eventsSearch(params), choices),
          organisation,
        })
      }
      view={<EventGroups search={search} />}
    />
  );
}
