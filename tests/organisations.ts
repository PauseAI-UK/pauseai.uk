// Organisations for tests that need one with only some parts.
import { TREATY_ORGANISATION, type Organisation } from "@/lib/organisations";

/**
 * AI Treaty Now without Events: Supporters' People and Admin's parts, and
 * none of events, letters to MPs, MPs or broadcasts, for what an
 * organisation without each of those has.
 */
export const WITHOUT_EVENTS: Organisation = {
  ...TREATY_ORGANISATION,
  parts: ["supporters/people", "admin/scheduled-jobs", "admin/accounts", "admin/keys"],
};
