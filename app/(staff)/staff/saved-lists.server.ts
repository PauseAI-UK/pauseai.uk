import "server-only";
import type { ParamValue, Params } from "@/lib/list-params";
import type { SavedList } from "@/lib/saved-filters";
import { savedFiltersState, type SavedFiltersState } from "@/lib/server/saved-filters.server";
import { filteredTitle } from "@/lib/staff-list-filters";
import { eventsCopy } from "@/lib/events/copy";
import { eventsFilterProblems } from "@/lib/events/filter-problems.server";
import { eventsSearch } from "@/lib/events/list-search";
import { oversightCopy } from "@/lib/oversight/copy";
import { changesFilterProblems } from "@/lib/oversight/filter-problems.server";
import { changesSearch } from "@/lib/oversight/list-search";
import { politiciansFilterProblems } from "@/lib/politicians/filter-problems.server";
import { politiciansSearch } from "@/lib/politicians/list-search";
import { supportersFilterProblems } from "@/lib/supporters/filter-problems.server";
import { supportersSearch } from "@/lib/supporters/list-search";
import { supportersCopy } from "./_components/supporters/copy";
import { politiciansCopy } from "./_components/politicians/copy";
import { SAVED } from "./saved-lists";

// The lists with saved filters (./saved-lists.ts), as their pages open them,
// each with what its feature gives: its parser, what's wrong with a filter
// of it that was kept, and its page's title. A page calls
// requireStaff() itself, first, as tests/checks/staff-auth.test.ts reads it
// there; then openSavedList() gives it the list's saved filters, with the
// one its URL loads, and what that finds, as the list's parser reads it, and
// its title, for generateMetadata, with what's on in the words the page gives.

/** Each list's parser, which of a saved filter's values the site no longer knows, and its page's title. */
const LISTS = {
  politicians: {
    parse: politiciansSearch,
    problems: politiciansFilterProblems,
    title: politiciansCopy.politicians.title,
  },
  supporters: { parse: supportersSearch, problems: supportersFilterProblems, title: supportersCopy.supporters.title },
  events: { parse: eventsSearch, problems: eventsFilterProblems, title: eventsCopy.events.title },
  "audit-log": { parse: changesSearch, problems: changesFilterProblems, title: oversightCopy.changes.title },
} satisfies Record<
  SavedList,
  { parse: (params: Params) => unknown; problems: (filter: { params: Params }) => Promise<string[]>; title: string }
>;

type Search<L extends SavedList> = ReturnType<(typeof LISTS)[L]["parse"]>;

/** A list with saved filters, opened: its saved filters, with the one loaded, and what it finds. */
export type OpenedList<L extends SavedList> = {
  saved: SavedFiltersState;
  search: Search<L>;
  /** Its page's title, with what `words` says is on, as its chips say it. */
  title(words: (search: Search<L>) => string[] | Promise<string[]>): Promise<string>;
};

/**
 * List `list` as its URL's `params` ask for it: the saved filter loaded, if
 * any, with what's left of it, and what the list's parser reads from that.
 */
export async function openSavedList<L extends SavedList>(
  list: L,
  params: Partial<Record<string, ParamValue>>,
): Promise<OpenedList<L>> {
  const saved = await savedFiltersState(SAVED[list], LISTS[list].problems, params);
  const search = (LISTS[list].parse as (params: Params) => Search<L>)(saved.params);
  return { saved, search, title: async (words) => filteredTitle(LISTS[list].title, await words(search)) };
}
