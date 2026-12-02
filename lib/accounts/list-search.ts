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
    columns: { email: "asc", lastSeen: "desc" },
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
    notice: ["last-admin", "last", "not-pauseai", "removed"].includes(search.notice) ? search.notice : "",
    sort: ACCOUNTS_LIST.sort(search),
  };
}

/** A staff member's page, for admins: their address, which is what names their account. */
export function accountHref(email: string): string {
  return `/staff/accounts/${encodeURIComponent(email)}`;
}

/** The address a staff member's page names, as its URL has it. */
export function accountFromPath(param: string): string {
  return decodeURIComponent(param).toLowerCase();
}
