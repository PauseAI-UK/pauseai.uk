// The events list: its page and every parameter its URL takes
// (defineStaffList, lib/staff-lists.ts), and what its URL's tab, filters,
// grouping and sort mean. Its terms are ./list-terms.ts, and its filter bar
// ./list-filters.ts.
import { among, anyAndNone, firstOf, notOf, pageNumber, type ParamValue } from "@/lib/list-params";
import { defineStaffList, type SearchOf } from "@/lib/staff-lists";
import { parseSort } from "@/lib/staff-sort";
import { listWindow } from "@/lib/time-windows";
import { EVENT_GROUPINGS, EVENT_SORTS, type EventFilter } from "./list-terms";

/** The events list. Its sorts are each tab's (EVENT_SORTS in ./list-terms.ts). */
export const EVENTS_LIST = defineStaffList({
  name: "events",
  path: "/staff/events",
  needs: "account",
  params: {
    /** "past" for the Past tab; blank for Future. */
    when: "one",
    q: "one",
    /** Staff emails, or NO_OWNER. */
    owner: "many",
    tag: "many",
    /** Cities, or ONLINE. */
    place: "many",
    /** "yes" for only those taken off Luma; blank leaves them out. */
    removed: "one",
    /** Those held in the last so many days. */
    held: "one",
    /** "owner" or "tag", for what's found in lists by it; blank for a table. */
    group: "one",
    sort: "one",
    dir: "one",
    page: "one",
    /** The saved filter loaded, by ID. */
    saved: "one",
  },
  choosing: ["q", "owner", "tag", "place", "removed", "held"],
  kept: ["when", "group"],
});

/** The events list's URL, as typed. */
export type EventsSearch = SearchOf<typeof EVENTS_LIST.params>;

/**
 * The events list's tab, filters, grouping and sort, each as typed and as
 * applied. A grouping it doesn't have is none; `view` gives one too, as links
 * with it were shared.
 */
export function eventsSearch(params: Partial<Record<string, ParamValue>>): EventsSearch & { filter: EventFilter } {
  const read = EVENTS_LIST.read(params);
  const [group] = among([read.group || firstOf(params.view)], EVENT_GROUPINGS);
  const search = { ...read, group: group ?? "" };
  const tab = search.when === "past" ? "past" : "future";
  const [owners, notOwners] = anyAndNone(search.owner, (values) => values);
  const [tags, notTags] = anyAndNone(search.tag, (values) => values);
  const [places, notPlaces] = anyAndNone(search.place, (values) => values);
  const filter: EventFilter = {
    tab,
    search: search.q.trim() || undefined,
    owner: owners,
    tag: tags,
    place: places,
    removed: search.removed === "yes",
    heldDays: listWindow(search.held),
    not: notOf({ owner: notOwners, tag: notTags, place: notPlaces }),
    group,
    sort: parseSort(EVENT_SORTS[tab], "start", search.sort, search.dir),
    page: pageNumber(search.page),
  };
  return { ...search, filter };
}
