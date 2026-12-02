// The events list's filter bar (lib/staff-list-filters.ts).
import { staffMemberText } from "@/lib/staff-member";
import { WINDOW_OPTIONS } from "@/lib/time-windows";
import { EVENT_MARKS, NO_OWNER, ONLINE } from "./list-terms";
import { isPlaceTag } from "./tags";
import { EVENTS_LIST } from "./list-search";
import { eventsCopy } from "./copy";
import { listFilters } from "@/lib/staff-list-filters";

/** The choices the events list's filters offer: every staff account, and every tag and city our events have. */
export type EventChoices = { staff: readonly string[]; tags: string[]; cities: string[] };

/**
 * The events list's filters, in its columns' order: where it is, as its
 * Place column says it, a city, a local group or online; its other tags;
 * its owner, or none; its marks on Luma, as they're beside its name, among
 * them taken off Luma, which finds only those, as the list leaves them out
 * otherwise, as the politicians list does test politicians; and when it was
 * held, only from the dashboard's tile. All but when can be chosen more than once.
 */
export const EVENT_FILTERS = listFilters(EVENTS_LIST, ({ staff, tags, cities }: EventChoices) => {
  const copy = eventsCopy.events;
  const places = [...new Set([...cities, ...tags.filter(isPlaceTag)])].sort((a, b) => a.localeCompare(b));
  const marks: Record<(typeof EVENT_MARKS)[number], string> = {
    removed: copy.removed,
    "members-only": copy.visibility["members-only"],
    private: copy.visibility.private,
    approval: copy.requireApproval,
  };
  return {
    place: {
      label: copy.filters.place,
      oneEach: true,
      options: [...places.map((place) => ({ value: place, label: place })), { value: ONLINE, label: copy.online }],
    },
    tag: {
      label: copy.filters.tag,
      options: tags.filter((tag) => !isPlaceTag(tag)).map((tag) => ({ value: tag, label: tag })),
    },
    owner: {
      label: copy.owner,
      oneEach: true,
      options: [
        { value: NO_OWNER, label: copy.noOwner },
        ...staff.map((email) => ({ value: email, label: staffMemberText(email) })),
      ],
    },
    mark: { label: copy.filters.mark, options: EVENT_MARKS.map((mark) => ({ value: mark, label: marks[mark] })) },
    held: { label: copy.filters.held, options: WINDOW_OPTIONS, linkedOnly: true },
  };
});
