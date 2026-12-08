// The lists with saved filters, each by its name in saved_filters.list, and
// reading which one a saved filter's form is for. Each list's definition is
// its feature's, so this sits above them all; what stores the filters
// (lib/server/saved-filters.server.ts) and the kit's chip
// (_components/ui/SavedFilters.tsx) are handed the list.
import { EVENTS_LIST } from "@/lib/events/list-search";
import { AUDIT_LOG_LIST } from "@/lib/oversight/list-search";
import { POLITICIANS_LIST } from "@/lib/politicians/list-search";
import { SAVED_LISTS, type SavedList, type SavedListOf } from "@/lib/saved-filters";
import { typedText } from "@/lib/staff-forms";
import { staffPartAt, type StaffPlace } from "@/lib/staff-sections";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";

export const SAVED = {
  politicians: POLITICIANS_LIST,
  supporters: SUPPORTERS_LIST,
  events: EVENTS_LIST,
  "audit-log": AUDIT_LOG_LIST,
} satisfies { [Name in SavedList]: SavedListOf<Name> };

/** The list a saved filter's form says it's for, if it's one that has them. */
function savedListOf(form: FormData): SavedList | undefined {
  const named = typedText(form, "list");
  return SAVED_LISTS.find((list) => list === named);
}

/**
 * The list a saved filter's form is for, which the form fills in itself:
 * thrown without one, as that's a bug in the form or a request made up.
 */
export function savedListFrom(form: FormData): SavedListOf {
  const list = savedListOf(form);
  if (!list) throw new Error("A saved filter's form came without its list");
  return SAVED[list];
}

/**
 * The part of the staff site whose list a saved filter's form is for, which
 * a staff member must be able to open to change its saved filters; the
 * dashboard, open to anyone logged in, for a form without a list, which
 * savedListFrom() then throws on. Asked before anyone's known to be staff,
 * so it throws nothing.
 */
export function savedFilterPlace(form: FormData): StaffPlace {
  const list = savedListOf(form);
  return list ? staffPartAt(SAVED[list].path)!.id : "dashboard";
}
