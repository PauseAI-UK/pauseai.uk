// The politicians list: its page, every parameter its URL takes and its
// sortable columns (defineStaffList, lib/staff-lists.ts), and what its URL's
// filters mean and find. Its filter bar is ./list-filters.ts.
import { staffHref } from "@/lib/staff-links";
import {
  among,
  anyAndNone,
  NOT,
  notOf,
  notValue,
  pageNumber,
  pairedValues,
  unpaired,
  type GivenParams,
} from "@/lib/list-params";
import { POLITICIAN_FLAGS } from "@/lib/politician-flags";
import { defineStaffList, type SearchOf, type SortOf } from "@/lib/staff-lists";
import { DASHBOARD_WINDOWS, listWindow } from "@/lib/time-windows";
import { EMAIL_STATES, HOUSES, isHouse, isPersonStatus, NATIONS, PERSON_STATUSES } from "./filters";
import type { AskStanding, PoliticianFilter } from "./records.server";

export const POLITICIANS_LIST = defineStaffList({
  name: "politicians",
  path: staffHref.politicians,
  params: {
    q: "one",
    house: "one",
    /** Blank for those in office, "any" for everyone. */
    status: "one",
    party: "many",
    flag: "many",
    /** Nations, as NATIONS. */
    nation: "many",
    email: "many",
    /** Asks, by slug: those asked each. */
    ask: "many",
    /** How they stand on the asks chosen, each value paired with its ask (pairedValue()); one not paired is the first ask's. */
    answer: "many",
    mailed: "many",
    /** Those who agreed to an ask in the last so many days. */
    agreed: "one",
    sort: "one",
    dir: "one",
    page: "one",
    /** Who the list is choosing for: a draft mailing's ID. Its rows can then be ticked, for the mailing. */
    mailing: "one",
    /**
     * While choosing, the tab after the houses: "ticked", only those ticked,
     * in place of what the filters find; "pasted", the lines of names pasted
     * and who each found. Blank for the list.
     */
    tab: "one",
    /** The saved filter loaded, by ID. */
    saved: "one",
  },
  choosing: {
    q: "typed",
    house: HOUSES,
    status: [...PERSON_STATUSES, "any"],
    party: "loaded",
    flag: POLITICIAN_FLAGS,
    nation: NATIONS,
    email: EMAIL_STATES,
    ask: "loaded",
    answer: "loaded",
    mailed: "loaded",
    agreed: DASHBOARD_WINDOWS.map(String),
  },
  sorts: {
    // The Asks column sorts by when their newest answer was recorded, newest first: the dashboard
    // counts signatures by the same time. First and last activity sort by the times
    // POLITICIAN_ACTIVITY in ./records.server.ts gives.
    columns: {
      name: "asc",
      house: "asc",
      constituency: "asc",
      party: "asc",
      emailsToThem: "desc",
      emailsFromThem: "desc",
      asks: "desc",
      first: "asc",
      active: "desc",
    },
    fallback: "name",
  },
});

export type PoliticianSort = SortOf<typeof POLITICIANS_LIST>;

/** The politicians list's URL, as typed. */
export type PoliticiansSearch = SearchOf<typeof POLITICIANS_LIST.params>;

/** How `ask` is chosen, from `answers`, each paired with its ask (pairedValues()): those it finds, and those it leaves out. */
function askStanding(ask: string, answers: string[]): AskStanding {
  const own = answers.flatMap((one) => {
    const { value, not } = notValue(one);
    const pair = unpaired(value);
    return pair.of === ask ? [(not ? NOT : "") + pair.value] : [];
  });
  const [answer, not] = anyAndNone(own, (values) => values);
  return { ask, ...(answer && { answer }), ...(not && { not }) };
}

/**
 * The politicians page's filter, from its URL: each field as typed, for the
 * form, and the filter they make, leaving out what's blank or unknown, but
 * for the status: those in office unless it's given. A filter that repeats
 * finds those with any of its values. The test politicians are left out,
 * unseen in the filters, unless the Marked filter finds them. Each answer
 * is to one of the asks chosen (pairedValues()), and is paired with it, as
 * typed too: one to an ask not chosen is left out.
 */
export function politiciansSearch(params: GivenParams): PoliticiansSearch & {
  filter: PoliticianFilter;
} {
  const search = POLITICIANS_LIST.read(params);
  const { house, status } = search;
  const asks = [...new Set(search.ask)];
  const answers = pairedValues(asks, search.answer);
  const [parties, notParties] = anyAndNone(search.party, (values) => values);
  const [flags, notFlags] = anyAndNone(search.flag, (values) => among(values, POLITICIAN_FLAGS));
  const [countries, notCountries] = anyAndNone(search.nation, (values) => among(values, NATIONS));
  const [emails, notEmails] = anyAndNone(search.email, (values) => among(values, EMAIL_STATES));
  const [mailedAbout, notMailedAbout] = anyAndNone(search.mailed, (values) => values);
  const filter: PoliticianFilter = {
    search: search.q.trim() || undefined,
    house: isHouse(house) ? house : undefined,
    status: isPersonStatus(status) ? status : status === "any" ? undefined : "in_office",
    party: parties,
    flags,
    country: countries,
    email: emails,
    mailed: mailedAbout,
    asks: asks.length ? asks.map((ask) => askStanding(ask, answers)) : undefined,
    agreedDays: listWindow(search.agreed),
    not: notOf({
      party: notParties,
      flags: flags?.includes("test") ? notFlags : [...new Set([...(notFlags ?? []), "test" as const])],
      country: notCountries,
      email: notEmails,
      mailed: notMailedAbout,
    }),
    sort: POLITICIANS_LIST.sort(search),
    page: pageNumber(search.page),
  };
  return {
    ...search,
    ask: asks,
    answer: answers,
    mailing: /^\d+$/.test(search.mailing) ? search.mailing : "",
    tab: search.tab === "ticked" || search.tab === "pasted" ? search.tab : "",
    filter,
  };
}
