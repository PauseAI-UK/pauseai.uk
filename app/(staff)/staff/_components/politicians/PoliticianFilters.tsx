import type { Organisation } from "@/lib/organisations";
import { POLITICIANS_LIST } from "@/lib/politicians/list-search";
import type { Ask } from "@/lib/asks/records.server";
import { filteredName, filterWords } from "@/lib/staff-list-filters";
import { POLITICIAN_FILTERS, politicianParams } from "@/lib/politicians/list-filters";
import type { PoliticiansSearch } from "@/lib/politicians/list-search";
import { firstOf, valuesOf, type Params } from "@/lib/list-params";
import type { SavedFiltersState } from "@/lib/server/saved-filters.server";
import FilterBar from "../ui/FilterBar";
import { savedFiltersProps, type SavedFilterActions } from "../ui/SavedFilters";
import { houseWords } from "@/lib/politicians/copy";
import { politiciansCopy } from "./copy";

const copy = politiciansCopy.politicians;

/** The list's house, search and filters that are on in `values`, its URL's parameters, in words. */
function wordsOf(values: Params, parties: string[], asks: Ask[]): string[] {
  const read = politicianParams(values);
  return [
    houseWords(firstOf(values.house)) ?? "",
    ...filterWords(POLITICIAN_FILTERS({ ask: valuesOf(read.ask), parties, asks }), read, "q"),
  ];
}

/** The politicians list's house, search and filters that are on, in words, as its tabs and chips say them. */
export function politicianWords(search: PoliticiansSearch, parties: string[], asks: Ask[]): string[] {
  return wordsOf(search, parties, asks);
}

/**
 * Search and filter the politicians list: the search, then its filters. The
 * house is the tabs over the list, which Clear filters keeps. `hidden` on a
 * view the filters don't choose, such as the tab of those ticked. `saved` is
 * its saved filters, each said in the same words.
 */
export default function PoliticianFilters({
  search,
  parties,
  asks,
  hidden = false,
  saved,
  organisation,
}: {
  search: PoliticiansSearch;
  parties: string[];
  asks: Ask[];
  hidden?: boolean;
  saved?: { state: SavedFiltersState; actions: SavedFilterActions };
  organisation: Organisation;
}) {
  if (hidden) return null;
  return (
    <FilterBar
      path={POLITICIANS_LIST.path}
      values={search}
      search={{ name: "q", label: copy.search }}
      filters={POLITICIAN_FILTERS({ ask: search.ask, parties, asks })}
      keep={["house"]}
      saved={
        saved &&
        savedFiltersProps({
          ...saved,
          list: "politicians",
          values: search,
          path: POLITICIANS_LIST.path,
          name: filteredName(politicianWords(search, parties, asks)),
          summary: (params) => wordsOf(params, parties, asks),
          organisation,
        })
      }
    />
  );
}
