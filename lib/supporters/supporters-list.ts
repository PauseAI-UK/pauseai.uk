// The supporters list as a list with a page, saved filters and a sort: its
// page, every parameter its URL takes, what each that chooses can be, and its
// sortable columns (defineStaffList, lib/staff-lists.ts). Apart from what its
// filters mean (./list-search.ts), so what lists every list with saved
// filters (app/(staff)/staff/saved-lists.ts) needn't import the supporters
// feature.
import { staffHref } from "@/lib/staff-links";
import { regionsOf, type Organisation } from "@/lib/organisations";
import { defineStaffList } from "@/lib/staff-lists";
import { DASHBOARD_WINDOWS } from "@/lib/time-windows";

/** How far from a place the Near filter reaches, in miles. */
export const NEAR_MILES = [5, 10, 25, 50, 100] as const;

/** The date filters' windows, in days. */
const WINDOWS = DASHBOARD_WINDOWS.map(String);

export const SUPPORTERS_LIST = defineStaffList({
  name: "supporters",
  path: staffHref.supporters,
  params: {
    q: "one",
    activity: "many",
    /** Each "<channel>:<topic>", with ":<answer>" or ":<reason>" after it, for one. */
    contact: "many",
    /** Luma event IDs. */
    event: "many",
    /** A campaign's slug; with `wrote` "no", those who didn't write in it. */
    campaign: "one",
    wrote: "one",
    /** The regions of the organisation's country, by their codes (regionsOf()): nations, or states. */
    nation: "many",
    /** MPs' politician IDs, or "any" for any MP. */
    mp: "many",
    /** A postcode, the first half of one, or a town; and how many miles from it. */
    near: "one",
    within: "one",
    /** Those first seen, registered for an event, or unsubscribed from Luma's emails in the last so many days. */
    first: "one",
    registered: "one",
    unsubscribed: "one",
    sort: "one",
    dir: "one",
    page: "one",
    /** After an erasure: "1", or "partly" with what couldn't be cleared in `why`, as codes. */
    erased: "one",
    /** The draft broadcast the list is choosing who for, by ID. */
    broadcast: "one",
    /** With `erased`, the codes above. */
    why: "one",
    /** The saved filter loaded, by ID. */
    saved: "one",
  },
  choosing: {
    q: "typed",
    /** The badges its supporters can have, which its forms decide (supporterBadges()). */
    activity: "loaded",
    contact: "loaded",
    event: "loaded",
    campaign: "loaded",
    wrote: ["no"],
    nation: (organisation: Organisation) => Object.keys(regionsOf(organisation).names),
    mp: "loaded",
    near: "typed",
    within: NEAR_MILES.map(String),
    first: WINDOWS,
    registered: WINDOWS,
    unsubscribed: WINDOWS,
  },
  sorts: {
    columns: {
      active: "desc",
      first: "asc",
      name: "asc",
      events: "desc",
      letters: "desc",
      broadcasts: "desc",
      notes: "desc",
    },
    fallback: "active",
  },
});
