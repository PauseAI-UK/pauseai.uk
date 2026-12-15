import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { cache } from "react";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import {
  choosingParams,
  sameParams,
  savedFilterId,
  savedParams,
  withoutValues,
  type SavedList,
  type SavedListOf,
} from "@/lib/saved-filters";
import { valuesOf, type ParamValue, type Params } from "@/lib/list-params";
import { logChange } from "./audit.server";
import { query, transaction, type Queryable } from "./db.server";
import { isInternational, phoneWords } from "@/lib/phone";

// Filters staff have saved on a list, shared with everyone who can open it,
// who can each change or delete any of them. Each is read and changed only
// through its list, so one's ID never reaches another list. The audit log
// gets its ID and list, never its name or parameters, which can name a
// supporter.

export type SavedFilter = {
  id: number;
  name: string;
  params: Params;
  createdBy: string;
  createdAt: Date;
  /** When it was last changed: when it was made, if it hasn't been. */
  changedAt: Date;
};

/** The saved filter a list's URL has loaded. */
export type LoadedFilter = {
  id: number;
  name: string;
  /** Its parameters, without any that no longer exist. */
  params: Params;
  /** Whether the URL's filters differ from it. */
  edited: boolean;
  /** Its values that no longer exist, each as "<parameter>=<value>". */
  gone: string[];
};

/** A list's saved filters, the one its URL has loaded, and the URL's parameters to use, without any that no longer exist. */
export type SavedFiltersState = { rows: SavedFilter[]; loaded?: LoadedFilter; params: Params };

const COLUMNS = `id::int AS id, name, params, created_by AS "createdBy", created_at AS "createdAt",
  coalesce(updated_at, created_at) AS "changedAt"`;

/** A list's saved filters, those changed most recently first. */
const listSavedFilters = cache(async function listSavedFilters(list: SavedList): Promise<SavedFilter[]> {
  return query<SavedFilter>(
    `SELECT ${COLUMNS} FROM saved_filters WHERE list = $1 ORDER BY coalesce(updated_at, created_at) DESC, id DESC`,
    [list],
  );
});

/**
 * What a list's URL means for its saved filters. A loaded filter's values
 * that no longer exist, as the list's feature says them (`problems`, its
 * filter-problems.server.ts), are left out of the list as well as said, so
 * the list runs on what's left, whichever link brought it here. An ID that's
 * unknown, deleted or another list's loads nothing.
 */
export async function savedFiltersState(
  list: SavedListOf,
  problems: (filter: { params: Params }) => Promise<string[]>,
  params: Partial<Record<string, ParamValue>>,
): Promise<SavedFiltersState> {
  const rows = await listSavedFilters(list.name);
  const id = savedFilterId(params.saved);
  const found = rows.find((row) => row.id === id);
  if (!found) return { rows, params: withoutValues(params, []) };
  const gone = await problems({ params: choosingParams(list, found.params) });
  const left = withoutValues(params, gone);
  const stored = savedParams(list, withoutValues(found.params, gone));
  return {
    rows,
    params: left,
    loaded: {
      id: found.id,
      name: found.name,
      params: stored,
      edited: !sameParams(savedParams(list, left), stored),
      gone,
    },
  };
}

/** Saves `params` as a new filter on `list`, as `by`. Returns its ID. */
export async function createSavedFilter(list: SavedListOf, name: string, params: Params, by: string): Promise<number> {
  return transaction(async (db) => {
    const [{ id }] = await query<{ id: number }>(
      "INSERT INTO saved_filters (list, name, params, created_by) VALUES ($1, $2, $3, $4) RETURNING id::int AS id",
      [list.name, name, JSON.stringify(savedParams(list, params)), by],
      db,
    );
    await logChange(by, "save filter", { id, list: list.name }, db);
    return id;
  });
}

/** Runs `sql` on a filter of `list`, with `values` after the list and the ID, and logs `action` if there is one. */
async function change(
  action: "update filter" | "rename filter" | "delete filter",
  list: SavedList,
  id: number,
  by: string,
  sql: string,
  values: unknown[],
): Promise<boolean> {
  return transaction(async (db) => {
    const rows = await query(`${sql} WHERE list = $1 AND id = $2 RETURNING id`, [list, id, ...values], db);
    if (rows.length) await logChange(by, action, { id, list }, db);
    return rows.length > 0;
  });
}

/** Gives a saved filter new parameters. False if `list` has no such filter. */
export async function updateSavedFilter(list: SavedListOf, id: number, params: Params, by: string): Promise<boolean> {
  return change(
    "update filter",
    list.name,
    id,
    by,
    "UPDATE saved_filters SET params = $3, updated_by = $4, updated_at = now()",
    [JSON.stringify(savedParams(list, params)), by],
  );
}

/** Gives a saved filter a new name. False if `list` has no such filter. */
export async function renameSavedFilter(list: SavedListOf, id: number, name: string, by: string): Promise<boolean> {
  return change(
    "rename filter",
    list.name,
    id,
    by,
    "UPDATE saved_filters SET name = $3, updated_by = $4, updated_at = now()",
    [name, by],
  );
}

/** Deletes a saved filter. False if `list` has no such filter. */
export async function deleteSavedFilter(list: SavedListOf, id: number, by: string): Promise<boolean> {
  return change("delete filter", list.name, id, by, "DELETE FROM saved_filters", []);
}

/** The parameters where words are typed, which can be someone's details. */
const TYPED_PARAMS = ["q", "near"];

/** `name` without `details`, each as whole words, ignoring case, the longest first as one can be inside another, and what they leave at its end. */
function nameWithout(name: string, details: string[]): string {
  let left = name;
  for (const detail of details.toSorted((one, other) => other.length - one.length)) {
    const escaped = detail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    left = left.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "giu"), "");
  }
  if (left === name) return name;
  return (
    left
      .replace(/\s+/g, " ")
      .replace(/ ([,:])/g, "$1")
      .replace(/[\s,:·]+$/u, "")
      .trim() || staffVocabulary.filters.saved.erasedName
  );
}

/** `params` without those typed that are one of `details`, in lower case; a place goes with its distance. */
function paramsWithout(params: Params, details: string[]): Params {
  const typed = (name: string) => valuesOf(params[name]).some((one) => details.includes(one.trim().toLowerCase()));
  const drop = TYPED_PARAMS.filter(typed);
  const without = drop.includes("near") ? [...drop, "within"] : drop;
  return Object.fromEntries(Object.entries(params).filter(([name]) => !without.includes(name)));
}

/** Someone's details that a saved filter's name or typed parameters can hold. */
type TypedDetails = { names: string[]; emails: string[]; numbers: string[]; postcodes: string[] };

/**
 * A supporter's details as staff would have typed them, in lower case, each
 * once: a number as people in the organisation's country write it too
 * (phoneWords()), with its spaces or without, as staff search by it so.
 */
async function asTyped(theirs: TypedDetails): Promise<string[]> {
  const given = [...theirs.names, ...theirs.emails, ...theirs.numbers, ...theirs.postcodes];
  const found = [...new Set(given.map((detail) => detail.trim().toLowerCase()))].filter((detail) => detail !== "");
  const { country } = await currentOrganisation();
  const written = found.filter(isInternational).map((number) => phoneWords(number, country));
  return [...new Set([...found, ...written.flatMap((words) => [words, words.replace(/ /g, "")])])];
}

/**
 * Takes a supporter's names, emails, phone numbers and postcodes out of
 * every saved filter's name and typed parameters, as `by`, in an erasure's
 * transaction. It matches each exactly, ignoring case, so a misspelling or
 * part of a name stays.
 */
export async function eraseFromSavedFilters(theirs: TypedDetails, by: string, db: Queryable): Promise<void> {
  const details = await asTyped(theirs);
  const filters = await query<{ id: number; name: string; params: Params }>(
    "SELECT id::int AS id, name, params FROM saved_filters FOR UPDATE",
    [],
    db,
  );
  for (const filter of filters) {
    const name = nameWithout(filter.name, details);
    const params = paramsWithout(filter.params, details);
    if (name !== filter.name || !sameParams(params, filter.params)) {
      await query(
        "UPDATE saved_filters SET name = $2, params = $3, updated_by = $4, updated_at = now() WHERE id = $1",
        [filter.id, name, JSON.stringify(params), by],
        db,
      );
    }
  }
}

/**
 * What takes a supporter's details out of a list's kept parameters, as
 * eraseFromSavedFilters() takes them out of a saved filter's, for filters
 * kept elsewhere, such as a broadcast's: given the parameters, those left,
 * or undefined when they held none of the details.
 */
export async function withoutDetails(theirs: TypedDetails): Promise<(params: Params) => Params | undefined> {
  const details = await asTyped(theirs);
  return (params) => {
    const left = paramsWithout(params, details);
    return sameParams(left, params) ? undefined : left;
  };
}
