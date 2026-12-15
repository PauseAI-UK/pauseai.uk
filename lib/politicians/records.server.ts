import "server-only";
import { cache } from "react";
import { windowStart } from "@/lib/time-windows";
import { now } from "@/lib/now";
import { AGREED_STATUSES, INVITED, NEVER_ASKED, REPLIED, type AskStatus, type RecordedStatus } from "@/lib/asks/asks";
import { answerSql, askingLetters, standings } from "@/lib/asks/invited";
import { MAILED, statusIn } from "@/lib/letters/status";
import type { Mp } from "@/lib/politicians/mp-lookup";
import type { MpStatuses } from "@/lib/content/pauseai-uk/email-your-mp";
import type { SortSpec } from "@/lib/staff-sort";
import type { PoliticianSort } from "./list-search";
import type { EmailState, House, Nation, PersonStatus } from "./filters";
import { FLAG_CONDITIONS, type PoliticianFlag } from "@/lib/politician-flags";
import { houseIsSql, housesOf, housesWhere } from "@/lib/politician-houses";
import { HONOUR_LETTERS, MEMBER_LETTERS, oneOf, STYLE_WORDS, TITLE_WORDS } from "@/lib/politician-names";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import {
  auditActions,
  CAMPAIGN_TITLES,
  type AuditEntry,
  type CampaignTitles,
  logChange,
} from "@/lib/server/audit.server";
import { ADDRESS_ACTIONS } from "@/lib/politicians/address-actions";
import { EMAIL_COUNTS } from "./email-counts.server";
import { CLOSE_ENOUGH, closeness, contains, everyWord } from "@/lib/server/search.server";
import { proxyTag } from "@/lib/letters/letters-inbox.server";
import { config } from "@/lib/server/config.server";
import { STAND_IN_PHOTO } from "./photo-hosts";
import { sql, type Sql } from "@/lib/server/sql.server";

// Politicians, the notable people who are in a parliament or were, and
// their answer to each ask. A politician is a row of notable_people, with
// what all notable people have, and one of politicians, with what only
// politicians have. They're imported nightly from their bodies' lists
// (politician-import.ts); staff set what no list has
// (politician-edits.ts), and statuses, in the staff interface.

export type { EmailState, House, Nation, PersonStatus } from "./filters";

export type StatusRecord = {
  status: RecordedStatus;
  /** yyyy-mm-dd, if known. */
  date: string | null;
  note: string;
  updatedAt: Date;
  updatedBy: string;
};

export type Politician = {
  id: number;
  /** Airtable's record ID, for those copied from it. Null for the test MPs, and anyone added by hand. */
  airtableId: string | null;
  /** The ID their body gives them, once an import has matched them to its list. */
  officialId: number | null;
  /** Their photo on their body's site, as its list gives it, if it does. */
  photoUrl: string | null;
  house: House;
  name: string;
  salutation: string;
  /** Their salutation is their name, as their gender isn't known: for staff to check. */
  salutationToCheck: boolean;
  constituency: string | null;
  party: string;
  country: Nation | null;
  email: string | null;
  status: PersonStatus;
  importantTarget: boolean;
  personalConnection: boolean;
  isTest: boolean;
  /** Their address bounced or complained, so nothing is sent to it (lib/email/email.server.ts). */
  emailBlocked: boolean;
  /** How many emails went to them, and came from them (politician-email-counts.ts). */
  emailsToThem: number;
  emailsFromThem: number;
  /** Their first and last activity with us: a letter to them, a reply, an answer to an ask, a one-off email either way (POLITICIAN_ACTIVITY). */
  firstActivityAt: Date | null;
  lastActivityAt: Date | null;
  /** What's recorded for them against each ask, by the ask's slug: their answer, or that staff marked them invited. */
  statuses: Record<string, StatusRecord>;
  /** The asks a letter put to them (askingLetters), by slug, each with when the last went. */
  askedByLetter: Record<string, Date>;
};

/** An MP the form can write to, with their row's ID. */
export type FoundMp = Mp & { id: number; isTest: boolean };

/** A politician's two rows, as n (notable_people) and p (politicians). */
const POLITICIANS = "notable_people n JOIN politicians p ON p.id = n.id";

const MP_COLUMNS = `n.id::int AS id, n.name, n.salutation, p.constituency, n.email, p.is_test AS "isTest",
  EXISTS (SELECT 1 FROM email_blocks b WHERE b.address = n.email_lower) AS unreachable`;

/** SQL for a politician's house, `p.house`, being one whose member a postcode finds: an MP's. */
export const FOUND_BY_POSTCODE = houseIsSql(
  "p.house",
  housesWhere((house) => house.byPostcode),
);

/** The MP in office for a constituency. */
export async function findMpInOffice(constituency: string): Promise<FoundMp | undefined> {
  const [mp] = await query<FoundMp>(
    `SELECT ${MP_COLUMNS} FROM ${POLITICIANS}
     WHERE ${FOUND_BY_POSTCODE} AND n.status = 'in_office' AND NOT p.is_test AND p.constituency = $1 LIMIT 1`,
    [constituency],
  );
  return mp;
}

/** The test MP with this postcode, added by the sync. */
export async function findTestMp(postcode: string): Promise<FoundMp | undefined> {
  const [mp] = await query<FoundMp>(`SELECT ${MP_COLUMNS} FROM ${POLITICIANS} WHERE p.test_postcode = $1`, [postcode]);
  return mp;
}

/** What one politician has answered to the letters we've asked them to sign, by ask. */
export async function statusesOf(politicianId: number): Promise<MpStatuses> {
  const rows = await query<{ ask: string; status: AskStatus }>(
    `SELECT ask, status FROM ask_statuses WHERE notable_person_id = $1 AND ask_kind = 'letter' AND ${answerSql("status")}`,
    [politicianId],
  );
  return Object.fromEntries(rows.map((row) => [row.ask, row.status]));
}

/** As SELECT_POLITICIANS gives it: the statuses and the letters' asks built as JSON, so their times as text. */
type Row = Omit<Politician, "statuses" | "askedByLetter"> & {
  statuses: Record<string, Omit<StatusRecord, "updatedAt"> & { updatedAt: string }> | null;
  askedByLetter: Record<string, string> | null;
};

/**
 * The first or last time a politician did something with us, or we with
 * them: a letter written to them, their reply, their answer to an ask, on
 * the day it was given if we know it, else when we recorded it, or a
 * one-off message that counts as an email to them or from them
 * (EMAIL_COUNTS, whose join the statement has).
 */
const POLITICIAN_ACTIVITY = (which: "first" | "last") => {
  const { agg, of, oneOff } = {
    first: { agg: "min", of: "least", oneOff: EMAIL_COUNTS.firstOneOff },
    last: { agg: "max", of: "greatest", oneOff: EMAIL_COUNTS.lastOneOff },
  }[which];
  return `${of}((SELECT ${agg}(x.at) FROM (
    SELECT l.created_at AS at FROM letters l WHERE l.notable_person_id = n.id
    UNION ALL SELECT l.replied_at FROM letters l WHERE l.notable_person_id = n.id
    UNION ALL SELECT coalesce(a.status_date::timestamptz, a.updated_at) FROM ask_statuses a WHERE a.notable_person_id = n.id
  ) x), ${oneOff})`;
};

const SELECT_POLITICIANS = `
  SELECT n.id::int AS id, n.airtable_id AS "airtableId", p.house,
    p.official_id AS "officialId", p.photo_url AS "photoUrl", n.name, n.salutation, n.salutation_to_check AS "salutationToCheck", p.constituency, p.party, p.country, n.email, n.status,
    n.important_target AS "importantTarget", n.personal_connection AS "personalConnection",
    p.is_test AS "isTest",
    EXISTS (SELECT 1 FROM email_blocks b WHERE b.address = n.email_lower) AS "emailBlocked",
    ${EMAIL_COUNTS.toThem} AS "emailsToThem", ${EMAIL_COUNTS.fromThem} AS "emailsFromThem",
    ${POLITICIAN_ACTIVITY("first")} AS "firstActivityAt", ${POLITICIAN_ACTIVITY("last")} AS "lastActivityAt",
    json_object_agg(s.ask, json_build_object(
      'status', s.status, 'date', to_char(s.status_date, 'YYYY-MM-DD'), 'note', s.note,
      'updatedAt', s.updated_at, 'updatedBy', s.updated_by
    )) FILTER (WHERE s.ask IS NOT NULL) AS statuses,
    (SELECT json_object_agg(w.ask, w.at) FROM (
      SELECT x.ask, max(x.at) AS at FROM (${askingLetters("l.notable_person_id = n.id")}) x GROUP BY x.ask
    ) w) AS "askedByLetter"
  FROM ${POLITICIANS} ${EMAIL_COUNTS.join} LEFT JOIN ask_statuses s ON s.notable_person_id = n.id`;

const SELECT = sql.raw(SELECT_POLITICIANS);

function toPolitician({ statuses, askedByLetter, ...row }: Row): Politician {
  const records = Object.entries(statuses ?? {}).map(([ask, record]) => [
    ask,
    { ...record, updatedAt: new Date(record.updatedAt) },
  ]);
  const letters = Object.entries(askedByLetter ?? {}).map(([ask, at]) => [ask, new Date(at)]);
  const photoUrl = row.photoUrl && config.fixtures ? STAND_IN_PHOTO : row.photoUrl;
  return { ...row, photoUrl, statuses: Object.fromEntries(records), askedByLetter: Object.fromEntries(letters) };
}

/** The filters that repeat, which can leave out as well as find. */
type NegatablePoliticianFilter = "party" | "flags" | "country" | "email" | "mailed";

/**
 * How a politician stands on an ask, by its slug: each a way `answer` and
 * `not` take, an answer they gave; REPLIED, any answer; INVITED, asked with
 * no answer yet; or NEVER_ASKED. With `answer`, they stand in any of its ways;
 * otherwise they were asked, answered or not. With `not`, in none of its ways.
 */
export type AskStanding = { ask: string; answer?: string[]; not?: string[] };

/** Who the politicians list shows. */
export type PoliticianWho = {
  /** Only these, by ID. */
  ids?: number[];
  /** Every word is in their name, constituency, party or email. */
  search?: string;
  house?: House;
  /** Those with this status, or, with "out", every status but in office. */
  status?: PersonStatus | "out";
  /** Those in any of these parties. */
  party?: string[];
  /** Those with any of these: the marks staff set, or a test politician. */
  flags?: PoliticianFlag[];
  /** Those in any of these nations. */
  country?: Nation[];
  /** Those with any of these: an address, none, or one that's blocked. */
  email?: EmailState[];
  /** Those a mailing about any of these asks, by slug, went to or is going to. */
  mailed?: string[];
  /** Only those who stand on every one of these asks as it says. */
  asks?: AskStanding[];
  /** Only those who agreed to an ask (AGREED_STATUSES), not by Airtable's record, in the last so many days. */
  agreedDays?: number;
  /** Those with none of these, each a filter above that repeats. */
  not?: Pick<PoliticianWho, NegatablePoliticianFilter>;
};

/** Who the politicians list shows, and how: its sort and page. */
export type PoliticianFilter = PoliticianWho & {
  sort?: SortSpec<PoliticianSort>;
  /** Which page of POLITICIANS_PAGE_SIZE, from 1. */
  page?: number;
};

const POLITICIANS_PAGE_SIZE = 100;

/**
 * Each sort's column in the query, by its name in the list's URL
 * (POLITICIANS_LIST). The Asks column sorts by when their newest answer was
 * recorded, not when staff marked them invited; first and last activity by
 * the times POLITICIAN_ACTIVITY gives.
 */
const POLITICIAN_COLUMNS: Record<PoliticianSort, string> = {
  name: "n.name COLLATE english",
  house: "p.house",
  constituency: "p.constituency",
  party: "p.party",
  emailsToThem: '"emailsToThem"',
  emailsFromThem: '"emailsFromThem"',
  asks: `(SELECT max(a.updated_at) FROM ask_statuses a WHERE a.notable_person_id = n.id AND ${answerSql("a.status")})`,
  first: '"firstActivityAt"',
  active: '"lastActivityAt"',
};

/** When we can write to a politician, or not. */
const BLOCKED = "EXISTS (SELECT 1 FROM email_blocks b WHERE b.address = n.email_lower)";
const EMAIL_CONDITIONS: Record<EmailState, string> = {
  yes: `(coalesce(n.email, '') <> '' AND NOT ${BLOCKED})`,
  none: "coalesce(n.email, '') = ''",
  blocked: BLOCKED,
};

/**
 * Whether a mailing about one of `asks` went to a politician, or is going
 * to: one of its letters to them that wasn't stopped or skipped.
 */
const mailedAbout = (asks: string[]) => sql`EXISTS (SELECT 1 FROM letters l JOIN letters_from_pauseai lp USING (id)
  JOIN mailings m ON m.id = lp.mailing_id
  WHERE l.notable_person_id = n.id AND m.ask = ANY(${asks})
    AND ${sql.raw(statusIn("l.status", MAILED))})`;

/** The conditions of the filters that repeat, those that are on: each finds those with any of its values. */
function anyOf(filter: Pick<PoliticianWho, NegatablePoliticianFilter>): Sql[] {
  const conditions: Sql[] = [];
  if (filter.party) conditions.push(sql`p.party = ANY(${filter.party})`);
  if (filter.flags) conditions.push(sql.or(filter.flags.map((flag) => sql.raw(FLAG_CONDITIONS[flag]))));
  if (filter.country) conditions.push(sql`p.country = ANY(${filter.country})`);
  if (filter.email) conditions.push(sql.or(filter.email.map((state) => sql.raw(EMAIL_CONDITIONS[state]))));
  if (filter.mailed) conditions.push(mailedAbout(filter.mailed));
  return conditions;
}

/**
 * Whether a politician stands on `ask` in one of the ways `answer` says
 * (standings()): an answer they gave; REPLIED, any answer; INVITED, asked
 * with no answer yet; NEVER_ASKED, never asked. With no `answer`, whether
 * they were asked at all.
 */
function answered(ask: string, answer?: string[]): Sql {
  const stands = (where: Sql) =>
    sql`EXISTS (SELECT 1 FROM (${sql.raw(standings((id) => `${id} = n.id`))}) w WHERE w.ask = ${ask}${where})`;
  // With nothing chosen, everyone asked.
  if (!answer) return stands(sql``);
  const given = answer.filter((one) => one !== INVITED && one !== NEVER_ASKED && one !== REPLIED);
  const conditions: Sql[] = [];
  if (answer.includes(REPLIED)) conditions.push(stands(sql` AND ${sql.raw(answerSql("w.status"))}`));
  if (answer.includes(INVITED)) conditions.push(stands(sql` AND w.status = ${INVITED}`));
  if (given.length > 0) conditions.push(stands(sql` AND w.status = ANY(${given})`));
  if (answer.includes(NEVER_ASKED)) conditions.push(sql`NOT ${stands(sql``)}`);
  return sql.or(conditions);
}

/** The conditions `filter` makes. With `closest`, the search is left out, for closestPoliticians to rank by. */
function politicianConditions(filter: PoliticianWho, closest = false): Sql[] {
  const where: Sql[] = [];
  if (filter.ids) where.push(sql`n.id = ANY(${filter.ids}::bigint[])`);
  if (filter.search && !closest) {
    // A word is also found among their other addresses, all but those staff said aren't theirs, and in the tag of
    // their proxy, the address letters to them go from: jane.smith.
    const words = everyWord(filter.search, (like) =>
      sql.or([
        ...["n.name", "p.constituency", "p.party", "n.email"].map((column) => contains(column, like)),
        sql`EXISTS (SELECT 1 FROM politician_addresses a WHERE a.notable_person_id = n.id AND a.source <> 'rejected' AND a.address ILIKE ${like})`,
        sql`EXISTS (SELECT 1 FROM proxies x WHERE x.notable_person_id = n.id AND x.tag ILIKE ${like})`,
      ]),
    );
    // Their whole proxy, letters+jane.smith@example.org, finds them by its tag.
    const tag = proxyTag(filter.search);
    where.push(
      tag
        ? sql.or([words, sql`EXISTS (SELECT 1 FROM proxies x WHERE x.notable_person_id = n.id AND x.tag = ${tag})`])
        : words,
    );
  }
  if (filter.house) where.push(sql`p.house = ${filter.house}`);
  if (filter.status === "out") where.push(sql`n.status <> 'in_office'`);
  else if (filter.status) where.push(sql`n.status = ${filter.status}`);
  where.push(...anyOf(filter));
  if (filter.agreedDays) {
    where.push(
      sql`EXISTS (SELECT 1 FROM ask_statuses a WHERE a.notable_person_id = n.id AND a.status = ANY(${AGREED_STATUSES}) AND a.updated_by <> 'airtable'
         AND a.updated_at >= ${windowStart(filter.agreedDays)} AND a.updated_at <= ${now()})`,
    );
  }
  // What's left out: a filter's condition not true, so one with no value, such as no party, is kept.
  if (filter.not) where.push(...anyOf(filter.not).map((condition) => sql`(${condition}) IS NOT TRUE`));
  for (const { ask, answer, not } of filter.asks ?? []) {
    where.push(answered(ask, answer));
    if (not) where.push(sql`(${answered(ask, not)}) IS NOT TRUE`);
  }
  return where;
}

/** The WHERE clause for `filter`. */
function politicianWhere(filter: PoliticianWho): Sql {
  return sql.where(politicianConditions(filter));
}

/**
 * A page of politicians for the staff interface, by the column asked for, by
 * name to start. A `limit` of null is every one,
 * for a download.
 */
export async function listPoliticians(
  filter: PoliticianFilter = {},
  limit: number | null = POLITICIANS_PAGE_SIZE,
): Promise<Politician[]> {
  const offset = ((filter.page ?? 1) - 1) * (limit ?? 0);
  const order = sql.raw(
    `${POLITICIAN_COLUMNS[filter.sort?.key ?? "name"]} ${filter.sort?.dir === "desc" ? "DESC" : "ASC"} NULLS LAST, n.name, n.id`,
  );
  const rows = await query<Row>(
    sql`${SELECT} ${politicianWhere(filter)} GROUP BY n.id, p.id ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`,
  );
  return rows.map(toPolitician);
}

/**
 * What the politicians page shows for `filter`: its page of them, how many
 * there are and on how many pages; and for a search, how many it finds out
 * of office, while it's of those in office, and in other houses, when one
 * house has none, and, when it finds none at all, the nearest names and how
 * many test politicians it finds, while they're left out.
 */
export async function politiciansPage(filter: PoliticianFilter) {
  const [politicians, total] = await Promise.all([listPoliticians(filter), countPoliticians(filter)]);
  const { search } = filter;
  const none = Boolean(search) && politicians.length === 0;
  const [outOfOffice, otherHouses, closest, tests] = await Promise.all([
    search && filter.status === "in_office" ? countPoliticians({ ...filter, status: "out" }) : 0,
    none && filter.house ? countPoliticians({ ...filter, house: undefined }) : 0,
    search && none ? closestPoliticians({ ...filter, search }) : [],
    // As the Marked filter has them when only Test politician is chosen.
    none && filter.not?.flags?.includes("test")
      ? countPoliticians({ ...filter, flags: ["test"], not: { ...filter.not, flags: undefined } })
      : 0,
  ]);
  return {
    politicians,
    total,
    page: filter.page ?? 1,
    pages: Math.max(1, Math.ceil(total / POLITICIANS_PAGE_SIZE)),
    pageSize: POLITICIANS_PAGE_SIZE,
    outOfOffice,
    otherHouses,
    closest,
    tests,
  };
}

export type PoliticiansPage = Awaited<ReturnType<typeof politiciansPage>>;

/** How many politicians `filter` finds. */
export async function countPoliticians(filter: PoliticianFilter): Promise<number> {
  const [{ count }] = await query<{ count: number }>(
    sql`SELECT count(*)::int AS count FROM ${sql.raw(POLITICIANS)} ${politicianWhere(filter)}`,
  );
  return count;
}

/**
 * For a search that finds no one: the politicians `filter`'s other filters
 * find whose name or constituency is nearest what was typed, nearest first,
 * leaving out any not as near as `enough`; with `namesOnly`, by name alone.
 */
export async function closestPoliticians(
  filter: PoliticianFilter & { search: string },
  limit = 5,
  enough = CLOSE_ENOUGH,
  namesOnly = false,
): Promise<Politician[]> {
  const text = filter.search;
  const near = namesOnly
    ? closeness("n.name", text)
    : sql`greatest(${closeness("n.name", text)}, ${closeness("p.constituency", text)})`;
  const where = sql.where([...politicianConditions(filter, true), sql`${near} >= ${enough}`]);
  const rows = await query<Row>(
    sql`${SELECT} ${where} GROUP BY n.id, p.id ORDER BY ${near} DESC, n.name COLLATE english LIMIT ${limit}`,
  );
  return rows.map(toPolitician);
}

/** The names of the politicians with these IDs, by ID: none for one there's no such politician. */
export async function politicianNames(ids: number[]): Promise<Record<number, string>> {
  const rows = await query<{ id: number; name: string }>(
    `SELECT n.id::int AS id, n.name FROM ${POLITICIANS} WHERE n.id = ANY($1::bigint[])`,
    [ids],
  );
  return Object.fromEntries(rows.map((row) => [row.id, row.name]));
}

/** Who a pasted name is looked for among: those in office, not the test politicians. */
const PASTE_AMONG: PoliticianFilter = { status: "in_office", not: { flags: ["test"] } };

/**
 * Words in a line pasted that aren't the name: a bullet or number before
 * it, anything in brackets, how they're styled, titles, the letters after
 * a member's name, whichever house's, and honours
 * (lib/politician-names.ts). A peer's rank stays, as it's part of their
 * name as we have it.
 */
const NOT_NAME = [
  /^\s*(?:[-*•·–]|\d+[.)])\s*/,
  /\([^)]*\)/g,
  new RegExp(`\\b(?:${oneOf([...STYLE_WORDS, ...TITLE_WORDS, ...MEMBER_LETTERS, ...HONOUR_LETTERS])})\\b\\.?`, "gi"),
  /[,;:]+/g,
];

/** A line pasted as the name, constituency or email it's meant to be, without the words around it. */
export function pastedName(line: string): string {
  if (line.includes("@")) return line.trim();
  return NOT_NAME.reduce((text, words) => text.replace(words, " "), line)
    .replace(/\s+/g, " ")
    .trim();
}

/** How many politicians a pasted line offers, when it doesn't find one. */
const PASTE_CHOICES = 5;

/** Who a line pasted found: those it ticks, those it might be, to choose from, and whether those are only near it. */
/** How a line pasted found someone: their name, constituency or email in it, or the words of it in their name or constituency. */
export type PastedBy = "name" | "constituency" | "email" | "words";

/**
 * Who a line pasted found: those it found, and how, by ID; those it might
 * be, to choose from; and whether those are only near it.
 */
export type Pasted = { matches: Politician[]; by: Record<number, PastedBy>; choices: Politician[]; near?: boolean };

/** Text as its words alone, lowercase, without accents, a space either side, as asWords is in SQL. */
function wordsOf(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")} `;
}

/** SQL for text as its words alone, lowercase, without accents, a space either side, to find a name in as whole words. */
const asWords = (text: Sql) => sql`' ' || regexp_replace(lower(unaccent(${text})), '[^a-z0-9]+', ' ', 'g') || ' '`;

/** How near a name must be to a line pasted to be offered for it: nearer than the list's search asks. */
const PASTE_NEAR_ENOUGH = 0.55;

/**
 * Whether a line pasted, without the words around a name, could be one:
 * two to four words, each starting with a capital, and no digits. Lines
 * of a page copied whole, such as a party, a heading or a menu, aren't.
 */
export function looksLikeName(text: string): boolean {
  const words = text.split(" ");
  return words.length >= 2 && words.length <= 4 && words.every((word) => /^\p{Lu}/u.test(word)) && !/\d/.test(text);
}

/** SQL for text as its words alone, without accents but keeping their case, a space either side. */
const asCasedWords = (text: Sql) => sql`' ' || regexp_replace(unaccent(${text}), '[^A-Za-z0-9]+', ' ', 'g') || ' '`;

/** Every email address in some text, lowercase. */
export function emailsIn(text: string): string[] {
  return (text.match(/[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[a-z]{2,}/gi) ?? []).map((one) => one.toLowerCase());
}

/**
 * Who a line pasted is, among those in office. First everyone it names,
 * however much else is in it (a row copied from a table, a list on one
 * line, a page): whose whole name is in it, whose constituency is, as
 * written, capitals and all, so "Bath" is but "a bath" isn't, or whose
 * email address is. Each is found, but for a name two people have, who
 * are to choose between. Then, only for a line that looks like a name,
 * those with every word of it in their name or constituency, found if
 * there's only one; then the nearest names, by name alone, if any are
 * near.
 */
export async function findPasted(line: string): Promise<Pasted> {
  return pastedFrom(line, (await namedIn([line]))[0]);
}

/**
 * Everyone each of `lines` names, among those in office, a list for each
 * line, by name: whose whole name is in it, whose constituency is, as
 * written, capitals and all, or whose email address is. One query for
 * every line, however many are pasted.
 */
async function namedIn(lines: string[]): Promise<Politician[][]> {
  const emails = lines.flatMap((line, i) => emailsIn(line).map((email) => ({ i: i + 1, email })));
  // Each line's words and each politician's worked out once, not again for every pair compared: a paste of
  // 1,500 lines among 1,800 politicians then takes under a second rather than ten.
  const pairs = await query<{ i: number; id: number }>(
    sql`WITH l AS MATERIALIZED (
          SELECT i::int AS i, ${asWords(sql`line`)} AS words, ${asCasedWords(sql`line`)} AS cased
          FROM unnest(${lines}::text[]) WITH ORDINALITY AS t(line, i)
        ), them AS MATERIALIZED (
          SELECT n.id::int AS id, ${asWords(sql`n.name`)} AS words, n.email_lower AS email,
            CASE WHEN p.constituency <> '' THEN ${asCasedWords(sql`p.constituency`)} END AS place
          FROM ${sql.raw(POLITICIANS)} ${politicianWhere(PASTE_AMONG)}
        )
        SELECT l.i, them.id FROM l JOIN them ON l.words LIKE '%' || them.words || '%' OR l.cased LIKE '%' || them.place || '%'
        UNION
        SELECT e.i::int, them.id FROM unnest(${emails.map((one) => one.i)}::int[], ${emails.map((one) => one.email)}::text[])
          AS e(i, email) JOIN them ON them.email = e.email`,
  );
  // In the list's order, by name.
  const people = await listPoliticians({ ids: [...new Set(pairs.map((pair) => pair.id))] }, null);
  return lines.map((_, i) => {
    const ids = new Set(pairs.filter((pair) => pair.i === i + 1).map((pair) => pair.id));
    return people.filter((one) => ids.has(one.id));
  });
}

/** Who a line pasted is, given those it names (namedIn), findPasted's way. */
async function pastedFrom(line: string, named: Politician[]): Promise<Pasted> {
  const text = pastedName(line);
  if (!text) return { matches: [], by: {}, choices: [] };
  if (named.length) {
    const shared = (one: Politician) => named.filter((other) => other.name === one.name).length > 1;
    const emails = emailsIn(line);
    const by = (one: Politician): PastedBy =>
      emails.includes(one.email?.toLowerCase() ?? "")
        ? "email"
        : wordsOf(line).includes(wordsOf(one.name))
          ? "name"
          : "constituency";
    const matches = named.filter((one) => !shared(one));
    return {
      matches,
      by: Object.fromEntries(matches.map((one) => [one.id, by(one)])),
      choices: named.filter(shared),
    };
  }
  if (!looksLikeName(text)) return { matches: [], by: {}, choices: [] };
  const words = (
    await query<Row>(
      sql`${SELECT} ${politicianWhere(PASTE_AMONG)}
       AND ${everyWord(text, (like) => sql.or([contains("n.name", like), contains("p.constituency", like)]))}
       GROUP BY n.id, p.id ORDER BY n.name COLLATE english, n.id LIMIT ${PASTE_CHOICES}`,
    )
  ).map(toPolitician);
  if (words.length === 1) return { matches: words, by: { [words[0].id]: "words" }, choices: [] };
  if (words.length) return { matches: [], by: {}, choices: words };
  return {
    matches: [],
    by: {},
    // By name alone: a constituency's found as it's written, and one near in its letters is another place.
    choices: await closestPoliticians({ ...PASTE_AMONG, search: text }, PASTE_CHOICES, PASTE_NEAR_ENOUGH, true),
    near: true,
  };
}

/**
 * Who the lines pasted are, line by line, findPasted's way, keeping only
 * what's of use: someone found once, at the first line that finds them,
 * so a constituency under a name doesn't find them again; and no line
 * that found no one, which is only counted, as `skipped`.
 */
export async function findPastedLines(
  lines: string[],
): Promise<{ lines: (Pasted & { line: string })[]; skipped: number }> {
  const named = await namedIn(lines);
  const found = await Promise.all(lines.map(async (line, i) => ({ line, ...(await pastedFrom(line, named[i])) })));
  const seen = new Set<number>();
  const fresh = (people: Politician[]) => people.filter((one) => !seen.has(one.id));
  const kept: (Pasted & { line: string })[] = [];
  let skipped = 0;
  for (const one of found) {
    const matches = fresh(one.matches);
    const choices = fresh(one.choices);
    for (const person of [...matches, ...choices]) seen.add(person.id);
    if (matches.length + choices.length) kept.push({ ...one, matches, choices });
    // A line that found someone already found is a repeat, not one that found no one.
    else if (one.matches.length + one.choices.length === 0) skipped++;
  }
  return { lines: kept, skipped };
}

export type NewPolitician = {
  house: House;
  name: string;
  salutation?: string;
  email: string | null;
  constituency?: string | null;
  party?: string;
  airtableId?: string;
};

/** Adds a politician: their notable person, then their politician row. Returns their ID. */
export async function addPolitician(politician: NewPolitician, db: Queryable, testPostcode?: string): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO notable_people (kind, name, salutation, email, airtable_id)
     VALUES ('politician', $1, $2, $3, $4) RETURNING id::int AS id`,
    [politician.name, politician.salutation ?? "", politician.email, politician.airtableId ?? null],
    db,
  );
  await query(
    `INSERT INTO politicians (id, house, constituency, party, is_test, test_postcode) VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      id,
      politician.house,
      politician.constituency ?? null,
      politician.party ?? "",
      testPostcode !== undefined,
      testPostcode ?? null,
    ],
    db,
  );
  return id;
}

/** Every party a politician is in, for the list's filter. */
export const listParties = cache(async function listParties(): Promise<string[]> {
  const rows = await query<{ party: string }>(
    "SELECT DISTINCT party FROM politicians WHERE party <> '' ORDER BY party",
  );
  return rows.map((row) => row.party);
});

export const getPolitician = cache(async function getPolitician(id: number): Promise<Politician | undefined> {
  const [row] = await query<Row>(`${SELECT_POLITICIANS} WHERE n.id = $1 GROUP BY n.id, p.id`, [id]);
  return row && toPolitician(row);
});

export type StatusChange = { status: RecordedStatus | null; date: string | null; note: string };

/**
 * Sets, or with a null status clears, what's recorded for one politician against one ask.
 * The ask's kind comes from the asks table, whose foreign keys refuse a
 * status the kind doesn't allow.
 */
export async function setStatus(politicianId: number, ask: string, change: StatusChange, staff: string): Promise<void> {
  await transaction(async (db) => {
    if (change.status) {
      await query(
        `INSERT INTO ask_statuses (notable_person_id, ask, ask_kind, status, status_date, note, updated_by)
         SELECT $1, slug, kind, $3, $4, $5, $6 FROM asks WHERE slug = $2
         ON CONFLICT (notable_person_id, ask) DO UPDATE
         SET status = $3, status_date = $4, note = $5, updated_by = $6, updated_at = now()`,
        [politicianId, ask, change.status, change.date, change.note, staff],
        db,
      );
    } else {
      await query("DELETE FROM ask_statuses WHERE notable_person_id = $1 AND ask = $2", [politicianId, ask], db);
    }
    await logChange(staff, "set status", { politicianId, ask, ...change }, db);
  });
}

/**
 * One politician on a letter's public list. memberId is the UK Parliament's
 * ID (members.parliament.uk/member/<id>), for an MP or peer whose ID we hold;
 * a devolved parliament's member has none.
 */
export type Signatory = { name: string; party: string; constituency: string; house: House; memberId: number | null };

/**
 * Everyone who has signed a letter we asked them to, for the public list.
 * Never the test MPs. An official ID is a member's ID on their body's list,
 * and Parliament's is the one members.parliament.uk uses.
 */
export async function signatories(ask: string): Promise<Signatory[]> {
  return query<Signatory>(
    `SELECT n.name, p.party, coalesce(p.constituency, '') AS constituency, p.house,
            CASE WHEN ${houseIsSql("p.house", housesOf("parliament"))} THEN p.official_id END AS "memberId"
     FROM ${POLITICIANS} JOIN ask_statuses s ON s.notable_person_id = n.id
     WHERE s.ask = $1 AND s.status = 'signed' AND NOT p.is_test
     ORDER BY n.name COLLATE english`,
    [ask],
  );
}

/** A change to one politician from the audit log: who, when, what, the details logged, and the titles of the campaigns they name by slug. */
export type PoliticianChange = AuditEntry & { campaignTitles: CampaignTitles };

/**
 * Everything the audit log holds about one politician, newest first: their
 * row added, their details edited, by staff or the sync, their record gone
 * from Airtable, their statuses set, by staff or an import, their address
 * blocked or unblocked, addresses staff added or removed, and one-off emails
 * staff took them off.
 */
export async function politicianHistory(id: number, email: string | null): Promise<PoliticianChange[]> {
  return query<PoliticianChange>(
    `SELECT a.id::int AS id, a.at, a.actor, a.action, a.details, ${CAMPAIGN_TITLES} AS "campaignTitles" FROM audit_log a
     WHERE (a.politician_id = $1
          AND a.action IN (${auditActions("add politician", "edit politician", "remove politician", "set status", ...ADDRESS_ACTIONS)}))
        OR ($2::text IS NOT NULL AND a.email_address = lower($2))
     ORDER BY a.at DESC, a.id DESC`,
    [id, email],
  );
}

/** Where someone stands on each ask they were asked, by the ask's slug (standings()): never asked, for one not here. */
export type Standings = Record<string, RecordedStatus>;

/**
 * Where each of these politicians stands on each ask (Standings), by ID:
 * one query for them all, as a letter's parts are worked out for every
 * reader at once.
 */
export async function askStandings(ids: number[]): Promise<Map<number, Standings>> {
  const rows = await query<{ id: number; ask: string; status: RecordedStatus }>(
    `SELECT DISTINCT w.id::int AS id, w.ask, w.status FROM (${standings((id) => `${id} = ANY($1::bigint[])`)}) w`,
    [ids],
  );
  const theirs = new Map<number, Standings>(ids.map((id) => [id, {}]));
  for (const row of rows) theirs.get(row.id)![row.ask] = row.status;
  return theirs;
}

/** A politician a mailing could go to: what its merge fields and conditions are made from. */
export type MailingPolitician = {
  id: number;
  name: string;
  salutation: string;
  constituency: string | null;
  party: string;
  house: House;
  email: string | null;
  blocked: boolean;
  standings: Standings;
};

/** Every politician `who` finds, by name, for a mailing to them. */
export async function mailingPoliticians(who: PoliticianWho): Promise<MailingPolitician[]> {
  const found = await query<Omit<MailingPolitician, "standings">>(
    sql`SELECT n.id::int AS id, n.name, n.salutation, p.constituency, p.party, p.house, n.email, ${sql.raw(BLOCKED)} AS blocked
     FROM ${sql.raw(POLITICIANS)} ${politicianWhere(who)} ORDER BY n.name COLLATE english, n.id`,
  );
  const theirs = await askStandings(found.map((politician) => politician.id));
  return found.map((politician) => ({ ...politician, standings: theirs.get(politician.id)! }));
}
