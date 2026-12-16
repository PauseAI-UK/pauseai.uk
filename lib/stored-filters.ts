// Who a list shows, kept apart from how it shows them (the sort and the
// page), as its URL parameters, so a mailing or a broadcast can keep it and
// run it again (lib/server/stored-filters.server.ts reads it back strictly).
import { valuesOf, type Params } from "@/lib/list-params";
import type { KeptList } from "@/lib/staff-lists";

/** The lists a mailing or a broadcast can be to, each by its list's name (lib/staff-lists.ts). */
export const FILTER_LISTS = ["politicians", "supporters"] as const;
export type FilterList = (typeof FILTER_LISTS)[number];

/**
 * The politicians ticked on the list, by ID: who a mailing goes to, exactly,
 * however few. And the last time everyone a filter found was ticked, that
 * filter's parameters, when, and who it found, so the mailing can say who
 * it's to as that group and those added or taken off.
 */
export type Picked = { ids: number[]; from?: { params: Params; at: string; found: number[] } };

/**
 * Who a list shows: the list, and its parameters that choose who. With
 * `picked`, those ticked are who it is, and the parameters aren't used.
 */
export type StoredFilter = { list: FilterList; params: Params; picked?: Picked };

/** A list a mailing or a broadcast can be to: its name, and its parameters that choose who it shows. */
export type FilterListOf<Name extends FilterList = FilterList> = Pick<KeptList<Name>, "name" | "choosing">;

/** Who `list`'s URL parameters show, without the sort, the page or anything else, nor blanks; any may be missing. */
export function storedFilter<Name extends FilterList>(
  list: FilterListOf<Name>,
  params: Partial<Record<string, string | string[]>>,
): StoredFilter & { list: Name } {
  const kept: Params = {};
  for (const name of list.choosing) {
    const values = valuesOf(params[name]);
    if (values.length) kept[name] = values.length === 1 ? values[0] : values;
  }
  return { list: list.name, params: kept };
}
