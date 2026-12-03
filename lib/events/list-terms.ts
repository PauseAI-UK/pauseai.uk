// The staff events list's terms: its tabs, sorts and groupings, its filters'
// special values, and the filter its URL says. The list's parser, its filter
// bar and what checks a saved filter of it (./list-search.ts,
// ./list-filters.ts, ./filter-problems.server.ts) read these, so they're
// apart from what applies them (./list.ts), which only the events page runs.
import type { SortColumns, SortSpec } from "@/lib/staff-sort";

/** The list's tabs: events still to come, and those past. */
export const EVENT_TABS = ["future", "past"] as const;
export type EventTab = (typeof EVENT_TABS)[number];

/**
 * Each tab's sortable columns, each with the direction a first click
 * gives: by default, those to come soonest first, those past latest first.
 */
export const EVENT_SORTS: Record<EventTab, SortColumns<EventSort>> = {
  future: { start: "asc", name: "asc", place: "asc", going: "desc", owner: "asc", doc: "asc" },
  past: { start: "desc", name: "asc", place: "asc", going: "desc", owner: "asc", doc: "asc" },
};
export type EventSort = "start" | "name" | "place" | "going" | "owner" | "doc";

/** How the list can show what it finds in lists, rather than a table: by owner and by tag. */
export const EVENT_GROUPINGS = ["owner", "tag"] as const;
export type EventGrouping = (typeof EVENT_GROUPINGS)[number];

/** The Owner filter's choice for events with no owner. */
export const NO_OWNER = "none";
/** The Place filter's choice for events online, which have no city. */
export const ONLINE = "online";

/**
 * The marks the On Luma filter finds, in its order: seen only by
 * invitation or by members, its guests needing approval, and, last, taken
 * off Luma, as they're beside an event's name (EventMarks).
 */
export const EVENT_MARKS = ["private", "members-only", "approval", "removed"] as const;
export type EventMark = (typeof EVENT_MARKS)[number];

/** The filters of the events list that repeat, which can leave out as well as find. */
export type NegatableEventFilter = "owner" | "tag" | "place" | "mark";

/** Which events the list shows. A filter that repeats finds those with any of its values. */
export type EventFilter = {
  tab: EventTab;
  /** Over the event's name, its hosts' names and emails, and its owner's email. */
  search?: string;
  /** Staff emails, or NO_OWNER. */
  owner?: string[];
  /** Luma tags. */
  tag?: string[];
  /** Cities, local groups' tags, or ONLINE. */
  place?: string[];
  /** Those with any of these marks but taken off Luma, which is `removed`. */
  mark?: Exclude<EventMark, "removed">[];
  /** Only those taken off Luma, or, by default, only those still on it. */
  removed: boolean;
  /** Only those that started in the last so many days. */
  heldDays?: number;
  /** Those with none of these, each a filter above that repeats. */
  not?: Pick<EventFilter, NegatableEventFilter>;
  /** In lists by this, all of them, not a page; or, by default, a table. */
  group?: EventGrouping;
  sort: SortSpec<EventSort>;
  page: number;
};
