import "server-only";
import { supportersSearch, type SupportersSearch } from "@/lib/supporters/list-search";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";
import { storedFilter } from "@/lib/stored-filters";
import { audienceSizes } from "./recipients.server";

// Who an event message from an event's or a conference's staff page goes to:
// everyone going to the event, or to any of the conference's, as the
// supporters list's Event filter counts them, by email, whatever lists
// they're on.

/**
 * The supporters list's filters for an event message to those going to any
 * of the events `eventIds`, and how many it would reach now, for its
 * button. No one for no events, which as a filter would find everyone.
 */
export async function eventAudience(eventIds: string[]): Promise<{ search: SupportersSearch; total: number }> {
  const params = { event: eventIds };
  const search: SupportersSearch = supportersSearch(params);
  if (eventIds.length === 0) return { search, total: 0 };
  const [total] = await audienceSizes([
    { filter: storedFilter(SUPPORTERS_LIST, params), terms: { channel: "email", topics: [] } },
  ]);
  return { search, total };
}
