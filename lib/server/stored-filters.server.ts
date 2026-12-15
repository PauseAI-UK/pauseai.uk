import "server-only";
import { notValue, valuesOf, type Params } from "@/lib/list-params";
import { storedFilter, type FilterList, type FilterListOf, type Picked, type StoredFilter } from "@/lib/stored-filters";
import type { Organisation } from "@/lib/organisations";
import type { LoadedOf, ParamValues, StaffList } from "@/lib/staff-lists";

// A mailing's stored filter (StoredFilter, lib/stored-filters.ts), or a saved
// filter's choices, read back strictly: a value the site no longer knows,
// such as a deleted event or a renamed party, is a problem to fix, as the
// list's parser would drop it and the filter would quietly find more people.
// What each list's values can be is said where the list is defined
// (lib/staff-lists.ts), and those its feature loads from the database by its
// feature (lib/<feature>/filter-problems.server.ts).

/** Whether `params` are a list's parameters that choose who, each text or a list of text. */
function isWhoParams(list: FilterListOf, params: unknown): params is Params {
  if (typeof params !== "object" || params === null) return false;
  return Object.entries(params).every(
    ([name, value]) =>
      list.choosing.includes(name) &&
      (typeof value === "string" || (Array.isArray(value) && value.every((one) => typeof one === "string"))),
  );
}

/** Whether `value` is a list of IDs: whole numbers above nought. */
function isIds(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((one) => Number.isSafeInteger(one) && one > 0);
}

/** Who was ticked, as read back, if it is that; otherwise undefined. */
function checkPicked(list: FilterListOf, value: unknown): Picked | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { ids, from } = value as Record<string, unknown>;
  if (!isIds(ids)) return undefined;
  if (from === undefined) return { ids };
  if (typeof from !== "object" || from === null) return undefined;
  const { params, at, found } = from as Record<string, unknown>;
  if (!isWhoParams(list, params) || typeof at !== "string" || Number.isNaN(Date.parse(at)) || !isIds(found)) {
    return undefined;
  }
  return { ids, from: { params: storedFilter(list, params).params, at, found } };
}

/** A stored filter of `list`, as read back from JSON, if it is one; otherwise undefined. */
export function checkStoredFilter<Name extends FilterList>(
  list: FilterListOf<Name>,
  value: unknown,
): (StoredFilter & { list: Name }) | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const { list: name, params, picked } = value as Record<string, unknown>;
  if (name !== list.name || !isWhoParams(list, params)) return undefined;
  const filter = storedFilter(list, params);
  if (picked === undefined) return filter;
  const read = checkPicked(list, picked);
  return read && { ...filter, picked: read };
}

/** What the site knows the values of each of a list's parameters that its feature loads, `Loaded`, can be. */
export type Known<Loaded extends string> = Record<Loaded, readonly string[]>;

/**
 * The values of `params` that `organisation` doesn't have, each as
 * "<parameter>=<value>": none, for a filter that can be run as it was
 * chosen. Only `list`'s parameters that choose what it finds are looked at,
 * each by the values it declares (lib/staff-lists.ts), and those its feature
 * loads by `loaded`, which has every one of them, as the types hold it to.
 */
export function unknownValues<V extends Readonly<Record<string, ParamValues>>>(
  list: Pick<StaffList, "choosing" | "valuesAt"> & { values: V },
  params: Params,
  organisation: Organisation,
  loaded: Known<LoadedOf<V>>,
): string[] {
  const chosen = Object.keys(params).filter((name) => list.choosing.includes(name));
  return chosen.flatMap((name) => {
    const listed = list.valuesAt(name, organisation);
    const known = listed === "loaded" ? (loaded as Record<string, readonly string[]>)[name] : listed;
    return valuesOf(params[name])
      .filter((one) => known !== "typed" && !known.includes(notValue(one).value))
      .map((one) => `${name}=${one}`);
  });
}
