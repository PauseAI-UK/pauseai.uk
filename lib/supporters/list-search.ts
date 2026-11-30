// The supporters list: its page, every parameter its URL takes and its
// sortable columns (defineStaffList, lib/staff-lists.ts), and what its URL's
// filters mean and find. Its filter bar is ./list-filters.ts.
import { campaignNamed } from "@/lib/content/campaigns";
import { among, anyAndNone, notOf, pageNumber, rowId, type ParamValue } from "@/lib/list-params";
import { COUNTRIES } from "@/lib/politicians/filters";
import { defineStaffList, type SearchOf, type SortOf } from "@/lib/staff-lists";
import { listWindow } from "@/lib/time-windows";
import { contactStates } from "./contact-permissions";
import { ANY_MP, isSupporterBadge, NEAR_MILES, type SupporterFilter } from "./supporters";

export const SUPPORTERS_LIST = defineStaffList({
  name: "supporters",
  path: "/staff/supporters",
  needs: "supporters",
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
    /** Nations, as COUNTRIES (lib/politicians/filters.ts). */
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
  choosing: [
    "q",
    "activity",
    "contact",
    "event",
    "campaign",
    "wrote",
    "nation",
    "mp",
    "near",
    "within",
    "first",
    "registered",
    "unsubscribed",
  ],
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

export type SupporterSort = SortOf<typeof SUPPORTERS_LIST>;

/** The supporters list's URL, as typed. */
export type SupportersSearch = SearchOf<typeof SUPPORTERS_LIST.params>;

/** The supporters list's filters and sort, each as typed and as applied. */
export function supportersSearch(params: Partial<Record<string, ParamValue>>): SupportersSearch & {
  filter: SupporterFilter;
} {
  const search = SUPPORTERS_LIST.read(params);
  const sorting = SUPPORTERS_LIST.sort(search);
  const [badges, notBadges] = anyAndNone(search.activity, (values) => values.filter(isSupporterBadge));
  const [states, notStates] = anyAndNone(search.contact, contactStates);
  const [events, notEvents] = anyAndNone(search.event, (values) => values);
  const [countries, notCountries] = anyAndNone(search.nation, (values) => among(values, COUNTRIES));
  const [mps, notMps] = anyAndNone(search.mp, (values) => values.flatMap((value) => rowId(value) ?? []));
  const [anyMp, noMp] = anyAndNone(search.mp, (values) => values.filter((value) => value === ANY_MP));
  const miles = NEAR_MILES.find((n) => String(n) === search.within) ?? NEAR_MILES[1];
  const campaign = campaignNamed(search.campaign);
  const filter: SupporterFilter = {
    search: search.q.trim() || undefined,
    activity: badges,
    contact: states,
    event: events,
    campaign: campaign?.slug,
    wrote: campaign ? search.wrote !== "no" : undefined,
    country: countries,
    mp: mps,
    hasMp: anyMp && true,
    near: search.near.trim() ? { text: search.near.trim(), miles } : undefined,
    firstDays: listWindow(search.first),
    registeredDays: listWindow(search.registered),
    unsubscribedDays: listWindow(search.unsubscribed),
    not: notOf({
      activity: notBadges,
      contact: notStates,
      event: notEvents,
      country: notCountries,
      mp: notMps,
      hasMp: noMp && true,
    }),
    sort: sorting.key,
    dir: sorting.dir,
    page: pageNumber(search.page),
  };
  return { ...search, filter };
}
