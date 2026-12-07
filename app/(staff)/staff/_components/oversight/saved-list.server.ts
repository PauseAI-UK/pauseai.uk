import "server-only";
import { oversightCopy } from "@/lib/oversight/copy";
import { changesFilterProblems } from "@/lib/oversight/filter-problems.server";
import { AUDIT_LOG_LIST, changesSearch } from "@/lib/oversight/list-search";
import type { SavedListPage } from "@/lib/server/saved-lists.server";

/** The audit log, as its page opens it (openSavedList). */
export const auditLogSavedList = {
  list: AUDIT_LOG_LIST,
  parse: changesSearch,
  problems: changesFilterProblems,
  title: oversightCopy.changes.title,
} satisfies SavedListPage<ReturnType<typeof changesSearch>>;
