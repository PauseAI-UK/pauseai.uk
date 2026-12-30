// Organisations for tests of what one with only some parts has and hasn't. A
// test never takes that from March to Freeze AI's parts as they stand, which
// grow.
import { ALLIANCE_ORGANISATION, type Organisation } from "@/lib/organisations";

/**
 * March to Freeze AI without Events: Supporters' People and Admin's parts, and
 * none of events, letters to MPs, MPs or broadcasts, for what an
 * organisation without each of those has.
 */
export const WITHOUT_EVENTS: Organisation = {
  ...ALLIANCE_ORGANISATION,
  parts: ["supporters/people", "admin/scheduled-jobs", "admin/accounts", "admin/keys"],
};

/**
 * March to Freeze AI with these parts, whatever its own come to be: People,
 * Broadcasts, Events and Admin's, and none of campaigns, politicians,
 * mailings, press or conferences.
 */
export const WITH_BROADCASTS: Organisation = {
  ...ALLIANCE_ORGANISATION,
  parts: ["supporters/people", "supporters/broadcasts", "supporters/blocked-addresses", "outreach/events", "admin"],
};
