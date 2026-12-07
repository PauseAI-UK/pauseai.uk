import "server-only";
import type { ParamValue, Params } from "@/lib/list-params";
import type { SavedListOf } from "@/lib/saved-filters";
import { savedFiltersState, type SavedFiltersState } from "@/lib/server/saved-filters.server";
import { filteredTitle } from "@/lib/staff-list-filters";

// Opening a list with saved filters (app/(staff)/staff/saved-lists.ts), as its page does. A
// page calls requireStaff() itself, first, as tests/checks/staff-auth.test.ts
// reads it there; then openSavedList() gives it the list's saved filters,
// with the one its URL loads, and what that finds, as the list's parser reads
// it, and its title, for generateMetadata, with what's on in the words the
// page gives. Each list's definition is in its feature's folder
// (app/(staff)/staff/_components/<feature>/saved-list.server.ts), so a list's page imports
// its own feature's, and none of the other lists'.

/** A list with saved filters, as its page opens it: the list, its parser, which of a saved filter's values the site no longer knows, and its page's title. */
export type SavedListPage<Search> = {
  list: SavedListOf;
  parse: (params: Params) => Search;
  problems: (filter: { params: Params }) => Promise<string[]>;
  title: string;
};

/** A list with saved filters, opened: its saved filters, with the one loaded, and what it finds. */
export type OpenedList<Search> = {
  saved: SavedFiltersState;
  search: Search;
  /** Its page's title, with what `words` says is on, as its chips say it. */
  title(words: (search: Search) => string[] | Promise<string[]>): Promise<string>;
};

/**
 * List `page`'s list as its URL's `params` ask for it: the saved filter
 * loaded, if any, with what's left of it, and what the list's parser reads
 * from that.
 */
export async function openSavedList<Search>(
  page: SavedListPage<Search>,
  params: Partial<Record<string, ParamValue>>,
): Promise<OpenedList<Search>> {
  const saved = await savedFiltersState(page.list, page.problems, params);
  const search = page.parse(saved.params);
  return { saved, search, title: async (words) => filteredTitle(page.title, await words(search)) };
}
