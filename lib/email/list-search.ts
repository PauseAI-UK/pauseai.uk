// The lists of blocked addresses, supporters' and politicians': their
// pages, their URL's parameters and sortable columns (defineStaffList,
// lib/staff-lists.ts), and what the URL's filters mean. What they filter by
// is ./block-filters.ts.
import { pageNumber, type ParamValue } from "@/lib/list-params";
import { defineStaffList, type SearchOf, type SortOf } from "@/lib/staff-lists";
import { BACKENDS, BLOCK_KINDS, FOUND_BY, type BlocksFilter } from "./block-filters";

/**
 * A list of blocked addresses' parameters and sorts, the same on both its
 * pages: newest blocked first unless another sort is chosen. Times blocked
 * sorts most first, so the blocks that stop the most come to the top.
 */
const BLOCKS = {
  params: { q: "one", kind: "one", backend: "one", found: "one", sort: "one", dir: "one", page: "one" },
  choosing: ["q", "kind", "backend", "found"],
  sorts: {
    columns: { address: "asc", kind: "asc", backend: "asc", sent: "asc", refused: "desc", since: "desc" },
    fallback: "since",
  },
} as const;

/** Supporters' blocked addresses, and the numbers WhatsApp couldn't reach. */
export const BLOCKED_ADDRESSES_LIST = defineStaffList({
  path: "/staff/supporters/blocked-addresses",
  needs: "supporters",
  ...BLOCKS,
});

/** Politicians' blocked addresses. */
export const ADDRESSES_TO_FIX_LIST = defineStaffList({
  path: "/staff/politicians/addresses-to-fix",
  needs: "account",
  ...BLOCKS,
});

export type BlockSort = SortOf<typeof BLOCKED_ADDRESSES_LIST>;

/** A list of blocked addresses' URL, as typed, the same on both its pages. */
export type BlocksSearch = SearchOf<typeof BLOCKED_ADDRESSES_LIST.params>;

/**
 * A list of blocked addresses' URL: as typed; its page; and its filters, a
 * search of the addresses and numbers, what blocked them (BLOCK_KINDS), who
 * told us (BACKENDS), and what was being sent (FOUND_BY), and its sort.
 */
export function emailsSearch(params: Partial<Record<string, ParamValue>>): {
  search: BlocksSearch;
  page: number;
  filter: BlocksFilter;
} {
  const search = BLOCKED_ADDRESSES_LIST.read(params);
  return {
    search,
    page: pageNumber(search.page),
    filter: {
      kind: BLOCK_KINDS.find((one) => one === search.kind),
      backend: BACKENDS.find((one) => one === search.backend),
      found: FOUND_BY.find((one) => one === search.found),
      search: search.q.trim() || undefined,
      sort: BLOCKED_ADDRESSES_LIST.sort(search),
    },
  };
}
