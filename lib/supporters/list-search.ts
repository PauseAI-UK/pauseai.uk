// The supporters list: its page, every parameter its URL takes and its
// sortable columns (defineStaffList, lib/staff-lists.ts), and what its URL's
// filters mean and find. Its filter bar is ./list-filters.ts.
import { among, anyAndNone, notOf, pageNumber, rowId, type ParamValue } from "@/lib/list-params";
import { COUNTRIES } from "@/lib/politicians/filters";
import type { SearchOf, SortOf } from "@/lib/staff-lists";
import { SUPPORTERS_LIST } from "./supporters-list";
import { listWindow } from "@/lib/time-windows";
import { contactStates } from "./contact-permissions";
import { ANY_MP, isSupporterBadge, NEAR_MILES, type SupporterFilter } from "./supporters";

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
  const campaign = search.campaign.trim() || undefined;
  const filter: SupporterFilter = {
    search: search.q.trim() || undefined,
    activity: badges,
    contact: states,
    event: events,
    campaign,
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
