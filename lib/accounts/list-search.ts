// The staff accounts' list: its page, its URL's parameters and its sortable
// columns (defineStaffList, lib/staff-lists.ts), and what its URL says.
import type { ParamValue } from "@/lib/list-params";
import { defineStaffList, type SortOf } from "@/lib/staff-lists";
import type { SortSpec } from "@/lib/staff-sort";

/** The staff accounts. It's by address unless another sort is chosen. */
export const ACCOUNTS_LIST = defineStaffList({
  path: "/staff/accounts",
  needs: "admin",
  params: { notice: "one", sort: "one", dir: "one" },
  sorts: {
    columns: { email: "asc", added: "desc", lastLogin: "desc", lastSeen: "desc", sessions: "desc", gmail: "desc" },
    fallback: "email",
  },
});

export type AccountSort = SortOf<typeof ACCOUNTS_LIST>;

/** The accounts page's notice, after a refused change. */
export function accountsSearch(params: Partial<Record<string, ParamValue>>): {
  notice: string;
  sort: SortSpec<SortOf<typeof ACCOUNTS_LIST>>;
} {
  const search = ACCOUNTS_LIST.read(params);
  return {
    notice: ["last-admin", "not-pauseai", "removed"].includes(search.notice) ? search.notice : "",
    sort: ACCOUNTS_LIST.sort(search),
  };
}
