// The lists of letters, a campaign's and every email with a politician:
// each one's page, every parameter its URL takes and its sortable columns
// (defineStaffList, lib/staff-lists.ts), and what its URL's filters mean and
// find. The correspondence page's filter bar is ./list-filters.ts.
import { among, anyAndNone, notOf, pageNumber, rowId, type ParamValue } from "@/lib/list-params";
import { POLITICIAN_FLAGS, type PoliticianFlag } from "@/lib/politician-flags";
import { defineStaffList, type SearchOf, type SortOf } from "@/lib/staff-lists";
import type { SortSpec } from "@/lib/staff-sort";
import { DASHBOARD_WINDOWS, listWindow, type DashboardWindow } from "@/lib/time-windows";
import { LETTER_STATES } from "./copy-states";
import { SUPPORTER_LETTER_STATUSES } from "./status";

/** A campaign's letters, on the campaign's page. It's newest written first unless another sort is chosen. */
export const LETTERS_LIST = defineStaffList({
  path: "/staff/supporters/campaigns/[slug]",
  params: {
    tab: "one",
    status: "one",
    q: "one",
    /** As LETTER_REPLIES. */
    answered: "one",
    /** Campaigns' slugs. */
    campaign: "many",
    /** The MP's markers, as POLITICIAN_FLAGS. */
    flag: "many",
    /** What sent it, as LETTER_BACKENDS. */
    backend: "many",
    sort: "one",
    dir: "one",
    page: "one",
  },
  sorts: {
    columns: {
      status: "asc",
      from: "asc",
      to: "asc",
      campaign: "asc",
      ownWords: "desc",
      backend: "asc",
      created: "desc",
      sent: "desc",
      replied: "desc",
    },
    fallback: "created",
  },
});

export type LetterSort = SortOf<typeof LETTERS_LIST>;

/** Which of a campaign's letters its counts can show: those in one state, or whose text was changed. */
export const LETTER_TABS = [...LETTER_STATES, "changed"] as const;
export type LetterTab = (typeof LETTER_TABS)[number];

/** A campaign's letters' URL, as typed. */
export type LettersSearch = SearchOf<typeof LETTERS_LIST.params>;

/**
 * What sent a letter: pauseai.info's old form, whose letters are copied
 * from Airtable, or this site, by Postmark or by a staff member's Gmail.
 */
export const LETTER_BACKENDS = ["airtable", "postmark", "gmail"] as const;
export type LetterBackend = (typeof LETTER_BACKENDS)[number];

/**
 * What came back to a letter: a written reply, only an automatic one (an
 * office's acknowledgement or out-of-office), or neither.
 */
export const LETTER_REPLIES = ["yes", "auto", "no"] as const;
export type LetterReply = (typeof LETTER_REPLIES)[number];

/** The filters of the letters list that repeat, which can leave out as well as find. */
type NegatableLetterFilter = "campaign" | "flags" | "backend";

/** Which letters the letters page lists (recentLetters in ./records.server.ts). */
export type LetterFilter = {
  /** A letter's status, as SUPPORTER_LETTER_STATUSES. */
  status?: string;
  /** Over the sender's name and email, and the MP's name. */
  search?: string;
  /** What came back to it. */
  answered?: LetterReply;
  /** Which of a campaign's counts it's showing. */
  tab?: LetterTab;
  /** In any of these campaigns, by slug. */
  campaign?: string[];
  /** To an MP with any of these markers. */
  flags?: PoliticianFlag[];
  /** Sent by any of these. */
  backend?: LetterBackend[];
  /** One supporter's letters (/staff/supporters/people/[id]/letters). */
  supporterId?: number;
  /** One letter (/staff/supporters/campaigns/letters/[id]). */
  letterId?: number;
  /** Those with none of these, each a filter above that repeats. */
  not?: Pick<LetterFilter, NegatableLetterFilter>;
  sort?: SortSpec<SortOf<typeof LETTERS_LIST>>;
};

/** What a campaign's slug looks like, as the campaigns table checks it. */
const isSlug = (value: string) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);

/** The letters page's filters and sort, as the URL gives them and as the server applies them. */
export function lettersSearch(
  params: Partial<Record<string, ParamValue>>,
): LettersSearch & { filter: LetterFilter & { page: number } } {
  const search = LETTERS_LIST.read(params);
  const [campaigns, notCampaigns] = anyAndNone(search.campaign, (values) => values.filter(isSlug));
  const [flags, notFlags] = anyAndNone(search.flag, (values) => among(values, POLITICIAN_FLAGS));
  const [backends, notBackends] = anyAndNone(search.backend, (values) => among(values, LETTER_BACKENDS));
  const filter: LetterFilter = {
    status: among([search.status], SUPPORTER_LETTER_STATUSES)[0],
    search: search.q.trim() || undefined,
    answered: among([search.answered], LETTER_REPLIES)[0],
    tab: among([search.tab], LETTER_TABS)[0],
    campaign: campaigns,
    flags,
    backend: backends,
    not: notOf({ campaign: notCampaigns, flags: notFlags, backend: notBackends }),
    sort: LETTERS_LIST.sort(search),
  };
  return { ...search, filter: { ...filter, page: pageNumber(search.page) } };
}

/** Who sent an email on the correspondence page, a one-off thread by its first message. */
export const EMAIL_SENDERS = ["supporter", "pauseai", "politician", "other"] as const;
export type EmailSender = (typeof EMAIL_SENDERS)[number];

/** What a row of the correspondence page is: a campaign's letter, a mailing's, or a one-off thread. */
export const EMAIL_TYPES = ["campaign", "mailing", "one-off"] as const;
export type EmailType = (typeof EMAIL_TYPES)[number];

/** Every email with a politician. It's newest sent first unless another sort is chosen. */
export const ALL_EMAILS_LIST = defineStaffList({
  path: "/staff/politicians/correspondence",
  params: {
    q: "one",
    /** Senders, as EMAIL_SENDERS, those marked ! left out. */
    from: "many",
    /** Types, as EMAIL_TYPES, those marked ! left out. */
    type: "many",
    /** Politicians' IDs, those marked ! left out. */
    to: "many",
    /** Those sent in the last so many days. */
    sent: "one",
    /** "yes" or "no", whether it got a written reply; or a number, one in the last so many days. */
    replied: "one",
    /** The politicians' markers, as POLITICIAN_FLAGS, those marked ! left out. */
    flag: "many",
    sort: "one",
    dir: "one",
    page: "one",
  },
  choosing: {
    q: "typed",
    from: EMAIL_SENDERS,
    type: EMAIL_TYPES,
    to: "loaded",
    sent: DASHBOARD_WINDOWS.map(String),
    replied: ["yes", "no", ...DASHBOARD_WINDOWS.map(String)],
    flag: POLITICIAN_FLAGS,
  },
  sorts: {
    columns: { status: "asc", from: "asc", to: "asc", topic: "asc", sent: "desc", replied: "desc" },
    fallback: "sent",
  },
});

export type AllEmailsSort = SortOf<typeof ALL_EMAILS_LIST>;

/** How many letters the all-letters page shows at once. */
export const ALL_LETTERS_PAGE_SIZE = 100;

/** The correspondence page's filters, each as typed in its URL. */
export type AllLettersSearch = SearchOf<typeof ALL_EMAILS_LIST.params>;

/** Which emails the correspondence page shows, and which page of them. */
export type AllLettersFilter = {
  search?: string;
  from?: EmailSender[];
  notFrom?: EmailSender[];
  type?: EmailType[];
  notType?: EmailType[];
  to?: number[];
  notTo?: number[];
  sentDays?: DashboardWindow;
  replied?: "yes" | "no" | DashboardWindow;
  /** Politicians' markers: with any of them, or (`notFlags`) none. Test MPs are left out unless `flags` has "test". */
  flags?: PoliticianFlag[];
  notFlags?: PoliticianFlag[];
  sort: SortSpec<SortOf<typeof ALL_EMAILS_LIST>>;
  page: number;
};

/** The correspondence page's filters, as typed and as applied. */
export function allLettersSearch(params: Partial<Record<string, ParamValue>>): AllLettersSearch & {
  filter: AllLettersFilter;
} {
  const search = ALL_EMAILS_LIST.read(params);
  const [types, notTypes] = anyAndNone(search.type, (values) => among(values, EMAIL_TYPES));
  const [kinds, notKinds] = anyAndNone(search.from, (values) => among(values, EMAIL_SENDERS));
  const [people, notPeople] = anyAndNone(search.to, (values) => values.flatMap((value) => rowId(value) ?? []));
  const [flags, notFlags] = anyAndNone(search.flag, (values) => among(values, POLITICIAN_FLAGS));
  const { replied } = search;
  return {
    ...search,
    filter: {
      search: search.q.trim() || undefined,
      from: kinds,
      notFrom: notKinds,
      type: types,
      notType: notTypes,
      to: people,
      notTo: notPeople,
      sentDays: listWindow(search.sent),
      replied: replied === "yes" || replied === "no" ? replied : listWindow(replied),
      flags,
      notFlags,
      sort: ALL_EMAILS_LIST.sort(search),
      page: pageNumber(search.page),
    },
  };
}
