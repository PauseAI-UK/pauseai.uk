// How a staff list is defined, once: its page, who may open it, every
// parameter its URL takes, those that choose what it shows, and its sortable
// columns. From that come reading its URL (read), its sort (sort) and what a
// saved filter keeps (saved). Each list's definition is its feature's, with
// what each filter means and finds (lib/<feature>/list-search.ts), beside
// its filter bar's words and choices (lib/<feature>/list-filters.ts).
import { filtersPath, firstOf, valuesOf, type ParamValue } from "./list-params";
import { parseSort, type SortColumns, type SortSpec } from "./staff-sort";
import type { Permission } from "@/lib/accounts/permissions";

/** How a list's URL gives a parameter: one value, or several, for a filter chosen more than once, its name repeated. */
type Kind = "one" | "many";

/** A list's parameters, each by its name in the URL. */
export type ParamKinds = Record<string, Kind>;

/** A list's URL, as typed: each parameter's value, blank if it's not there, or a list of them for one that repeats. */
export type SearchOf<P extends ParamKinds> = { -readonly [K in keyof P]: P[K] extends "many" ? string[] : string };

/** A list's sortable columns, each with the direction a first click gives, and the one it's sorted by unless another is chosen. */
type Sorts<Key extends string> = { columns: SortColumns<Key>; fallback: NoInfer<Key> };

type Definition<P extends ParamKinds, Key extends string, Chosen extends keyof P & string> = {
  /** Its page's route. */
  path: string;
  /** What a staff member needs to open it: a permission, or only an account. */
  needs: Permission | "account";
  params: P;
  /** Those that choose what it shows, as against how: what a saved filter, or a mailing, keeps. */
  choosing?: readonly Chosen[];
  /** Those a saved filter keeps besides, such as a tab. */
  kept?: readonly (keyof P & string)[];
  sorts?: Sorts<Key>;
};

export type StaffList<
  P extends ParamKinds = ParamKinds,
  Key extends string = string,
  Chosen extends keyof P & string = keyof P & string,
> = Definition<P, Key, Chosen> & {
  /**
   * What its filters are kept under, for a list whose filters are kept: its
   * name in `saved_filters.list`, and in a mailing's or a broadcast's stored
   * filter (lib/stored-filters.ts).
   */
  name?: string;
  choosing: readonly Chosen[];
  /** Its sortable columns, for its table's headings: none for a list that has no sort. */
  columns: SortColumns<Key>;
  /** What a saved filter keeps of its URL: its tab, if it keeps one, what it shows, and its sort. */
  saved: readonly string[];
  /** Its URL's parameters, each as typed: a blank for one not there, and every value of one that repeats. */
  read(params: Partial<Record<string, ParamValue>>): SearchOf<P>;
  /** Its sort, from its URL's `sort` and `dir`: a column it has, in a direction, or its fallback in its natural direction. */
  sort(search: { sort?: string; dir?: string }): SortSpec<Key>;
};

/** The columns a list sorts by. */
export type SortOf<L> = L extends StaffList<ParamKinds, infer Key> ? Key : never;

/** A list whose filters are kept, under its name. */
export type KeptList<Name extends string = string> = StaffList & { name: Name };

/** A staff list, from its definition, and its name if its filters are kept. */
export function defineStaffList<
  const P extends ParamKinds,
  Key extends string = never,
  const Name extends string | undefined = undefined,
  const Chosen extends keyof P & string = never,
>(definition: Definition<P, Key, Chosen> & { name?: Name }): StaffList<P, Key, Chosen> & { name: Name } {
  const choosing = definition.choosing ?? [];
  return {
    ...definition,
    name: definition.name as Name,
    choosing,
    columns: definition.sorts?.columns ?? ({} as SortColumns<Key>),
    saved: [...(definition.kept ?? []), ...choosing, "sort", "dir"],
    read(params) {
      const entries = Object.entries(definition.params).map(([name, kind]) => [
        name,
        kind === "many" ? valuesOf(params[name]) : firstOf(params[name]),
      ]);
      return Object.fromEntries(entries) as SearchOf<P>;
    },
    sort({ sort, dir }) {
      const { columns, fallback } = definition.sorts!;
      return parseSort(columns, fallback, sort, dir);
    },
  };
}

/**
 * A list's URL with its search and filters off, as Clear filters leaves it:
 * of `values`, its URL as typed, only `keep` stays, such as a tab. Nothing
 * while no search, filter or saved filter is on, `keep` aside.
 */
export function clearedPath(
  list: Pick<StaffList, "path" | "choosing">,
  values: Partial<Record<string, ParamValue>>,
  keep: readonly string[] = [],
): string | undefined {
  const on = [...list.choosing, "saved"].some((name) => !keep.includes(name) && valuesOf(values[name]).length > 0);
  if (!on) return undefined;
  return filtersPath(list.path, Object.fromEntries(keep.map((name) => [name, valuesOf(values[name])])));
}
