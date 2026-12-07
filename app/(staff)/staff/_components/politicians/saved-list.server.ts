import "server-only";
import { politiciansFilterProblems } from "@/lib/politicians/filter-problems.server";
import { POLITICIANS_LIST, politiciansSearch } from "@/lib/politicians/list-search";
import type { SavedListPage } from "@/lib/server/saved-lists.server";
import { politiciansCopy } from "./copy";

/** The politicians' list, as its page opens it (openSavedList). */
export const politiciansSavedList = {
  list: POLITICIANS_LIST,
  parse: politiciansSearch,
  problems: politiciansFilterProblems,
  title: politiciansCopy.politicians.title,
} satisfies SavedListPage<ReturnType<typeof politiciansSearch>>;
