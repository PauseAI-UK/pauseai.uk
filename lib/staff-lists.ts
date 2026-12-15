// How a staff list is defined, once: its page, who may open it, every
// parameter its URL takes, those that choose what it shows with the values
// each can be, and its sortable columns. From that come reading its URL
// (read), its sort (sort), what a saved filter keeps (saved), and which of a
// filter's values an organisation has (valuesAt, listedAt, valuesAnywhere), which its
// filter bar, its parser and the check of a kept filter
// (lib/server/stored-filters.server.ts) all read. Each list's definition is its feature's, with
// what each filter means and finds (lib/<feature>/list-search.ts), beside
// its filter bar's words and choices (lib/<feature>/list-filters.ts).
import { filtersPath, firstOf, valuesOf, type ParamValue } from "./list-params";
import { ORGANISATIONS, type Organisation } from "./organisations";
import { parseSort, type SortColumns, type SortSpec } from "./staff-sort";

/** How a list's URL gives a parameter: one value, or several, for a filter chosen more than once, its name repeated. */
type Kind = "one" | "many";

/** A list's parameters, each by its name in the URL. */
export type ParamKinds = Record<string, Kind>;

/** A list's URL, as typed: each parameter's value, blank if it's not there, or a list of them for one that repeats. */
export type SearchOf<P extends ParamKinds> = { -readonly [K in keyof P]: P[K] extends "many" ? string[] : string };

/** A list's sortable columns, each with the direction a first click gives, and the one it's sorted by unless another is chosen. */
type Sorts<Key extends string> = { columns: SortColumns<Key>; fallback: NoInfer<Key> };

/**
 * What a parameter that chooses what a list shows can be, said once:
 * - `"typed"`, any words, as a search or a place;
 * - `"loaded"`, those its feature works out, from the database, such as the
 *   events, or by a rule of its own, where its page loads its bar's choices
 *   and where a kept filter is checked (lib/<feature>/filter-problems.server.ts);
 * - a list, the same for every organisation;
 * - a function of the organisation, for those that are its own, such as its
 *   country's regions.
 */
export type ParamValues = "typed" | "loaded" | readonly string[] | ((organisation: Organisation) => readonly string[]);

/** Those of a list's parameters that choose what it shows, each with what it can be. */
type Choosing<P extends ParamKinds> = { readonly [K in keyof P & string]?: ParamValues };

type Definition<P extends ParamKinds, Key extends string, C extends Choosing<P>> = {
  /** Its page's route, which says the part of the staff site it's in (lib/staff-sections.ts). */
  path: string;
  params: P;
  /** Those that choose what it shows, as against how, which a saved filter, or a mailing, keeps; each with what it can be. */
  choosing?: C;
  /** Those a saved filter keeps besides, such as a tab. */
  kept?: readonly (keyof P & string)[];
  sorts?: Sorts<Key>;
};

/** The parameters of `V`, a list's values, that its feature loads. */
export type LoadedOf<V> = { [K in keyof V]: V[K] extends "loaded" ? K : never }[keyof V] & string;

/** The parameters of `V`, a list's values, that are one of a list of values. */
export type ListedOf<V> = { [K in keyof V]: V[K] extends "typed" | "loaded" ? never : K }[keyof V] & string;

export type StaffList<
  P extends ParamKinds = ParamKinds,
  Key extends string = string,
  Chosen extends keyof P & string = keyof P & string,
  V extends { readonly [K in Chosen]: ParamValues } = { readonly [K in Chosen]: ParamValues },
> = Omit<Definition<P, Key, V>, "choosing"> & {
  /**
   * What its filters are kept under, for a list whose filters are kept: its
   * name in `saved_filters.list`, and in a mailing's or a broadcast's stored
   * filter (lib/stored-filters.ts).
   */
  name?: string;
  /** Those that choose what it shows, in their order. */
  choosing: readonly Chosen[];
  /** What each of those can be. */
  values: V;
  /** What a parameter that's one of a list of values can be at `organisation`: "typed" or "loaded" for one that isn't. */
  valuesAt(name: Chosen, organisation: Organisation): readonly string[] | "typed" | "loaded";
  /** What a parameter that's one of a list of values can be at `organisation`, as its filter bar offers them. */
  listedAt(name: ListedOf<V>, organisation: Organisation): readonly string[];
  /**
   * What a parameter that's one of a list of values can be at any
   * organisation, for reading a URL where no organisation is in hand, such as
   * a broadcast's audience: a value another organisation has finds no one.
   */
  valuesAnywhere(name: ListedOf<V>): readonly string[];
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

/** What a parameter's values are, as a list, at `organisation`, or that it has no list. */
function listedAt(values: ParamValues, organisation: Organisation): readonly string[] | "typed" | "loaded" {
  return typeof values === "function" ? values(organisation) : values;
}

/** A staff list, from its definition, and its name if its filters are kept. */
export function defineStaffList<
  const P extends ParamKinds,
  Key extends string = never,
  const Name extends string | undefined = undefined,
  const C extends Choosing<P> = Record<never, never>,
>(
  definition: Definition<P, Key, C> & { name?: Name },
): StaffList<P, Key, keyof C & string, { readonly [K in keyof C & string]: NonNullable<C[K]> }> & { name: Name } {
  type Chosen = keyof C & string;
  const values = (definition.choosing ?? {}) as { readonly [K in Chosen]: NonNullable<C[K]> };
  const choosing = Object.keys(values) as Chosen[];
  const valuesAt = (name: Chosen, organisation: Organisation) => listedAt(values[name], organisation);
  // Only a parameter that's one of a list of values has them, which the types hold to.
  const listed = (name: Chosen, organisation: Organisation) => {
    const values = valuesAt(name, organisation);
    if (typeof values === "string") throw new Error(`The list's ${name} has no list of values`);
    return values;
  };
  return {
    ...definition,
    name: definition.name as Name,
    choosing,
    values,
    valuesAt,
    listedAt: listed,
    valuesAnywhere: (name) => [...new Set(ORGANISATIONS.flatMap((organisation) => listed(name, organisation)))],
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
