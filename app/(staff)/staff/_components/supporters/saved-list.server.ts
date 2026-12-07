import "server-only";
import { supportersFilterProblems } from "@/lib/supporters/filter-problems.server";
import { supportersSearch } from "@/lib/supporters/list-search";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";
import type { SavedListPage } from "@/lib/server/saved-lists.server";
import { supportersCopy } from "./copy";

/** The supporters' list, as its page opens it (openSavedList). */
export const supportersSavedList = {
  list: SUPPORTERS_LIST,
  parse: supportersSearch,
  problems: supportersFilterProblems,
  title: supportersCopy.supporters.title,
} satisfies SavedListPage<ReturnType<typeof supportersSearch>>;
