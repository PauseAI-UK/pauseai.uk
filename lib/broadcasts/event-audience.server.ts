import "server-only";
import { SUPPORTERS_LIST, supportersSearch, type SupportersSearch } from "@/lib/supporters/list-search";
import { storedFilter } from "@/lib/stored-filters";
import { audienceSizes } from "./recipients.server";

// Who an event message from an event's staff page goes to: everyone going to
// it, as the supporters list's Event filter counts them, by email, whatever
// lists they're on.

/**
 * The supporters list's filters for an event message to those going to
 * event `eventId`, and how many it would reach now, for its button.
 */
export async function eventAudience(eventId: string): Promise<{ search: SupportersSearch; total: number }> {
  const params = { event: eventId };
  const search: SupportersSearch = supportersSearch(params);
  const [total] = await audienceSizes([
    { filter: storedFilter(SUPPORTERS_LIST, params), terms: { channel: "email", topics: [] } },
  ]);
  return { search, total };
}
