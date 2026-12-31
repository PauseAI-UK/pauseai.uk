import { staffHref } from "@/lib/staff-links";
import "server-only";
import { ASK_STATUSES, INVITED, type AskStatus, type RecordedStatus } from "./asks";
import { answerSql, askingLetters, standings } from "./invited";
import { ASK_COLUMNS, type Ask } from "./records.server";
import { query } from "@/lib/server/db.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import type { staffVocabulary } from "@/lib/staff-vocabulary";

// What the asks list and an ask's own page show of each ask: its answers,
// who it was put to and how. Apart from the asks themselves
// (records.server.ts), which most staff pages read.

/** A campaign or mailing that put an ask: its link, name and letters. */
export type AskWay = {
  kind: "campaign" | "mailing";
  href: string;
  title: string;
  letters: number;
};

/** An ask, with how many people have given each answer, how many were written to, how many were asked and haven't answered, how many campaigns and mailings put it, and which. */
export type AskWithCounts = Ask & {
  /** How many gave each answer: none for an answer no one gave. */
  counts: Partial<Record<AskStatus, number>>;
  /** The days of its first and last letters, yyyy-mm-dd, if it has any. */
  firstLetter: string | null;
  lastLetter: string | null;
  writtenTo: number;
  /** How many of those written to replied to a letter. */
  replied: number;
  /** How many were asked, by a letter or as staff marked them, and haven't answered. */
  invited: number;
  campaigns: number;
  mailings: number;
  ways: AskWay[];
};

/**
 * Every ask, as listAsks() orders them, with how many gave each answer.
 *
 * The asks come through their slugs as an array, which the planner takes
 * for a few rows, as there are: on a never-analysed database it takes the
 * table itself for hundreds, and prices a dozen subqueries for each over
 * JIT's threshold (docs/database.md, "How fast a query has to be").
 */
export async function asksWithCounts(): Promise<AskWithCounts[]> {
  return query<AskWithCounts>(
    `SELECT ${ASK_COLUMNS}, ${ANSWER_COUNTS}, ${howAsked("$1")}
     FROM unnest(ARRAY(SELECT slug FROM asks)) k (slug) JOIN asks a ON a.slug = k.slug ${LETTERS_BY_ASK}
     ORDER BY a.date DESC, a.title`,
    [(await currentOrganisation()).timeZone],
  );
}

/**
 * Whether the notable person `id` isn't a test politician, in SQL. An ask's
 * counts and columns leave them out, as the politicians list they lead to
 * does unless it's asked for them.
 */
const notTest = (id: string) => `NOT EXISTS (SELECT 1 FROM politicians tp WHERE tp.id = ${id} AND tp.is_test)`;

/** One row's answers, and how many gave each. Those marked invited aren't among them. */
const ANSWER_COUNTS = `coalesce((SELECT json_object_agg(c.status, c.count) FROM (
    SELECT s.status, count(*)::int AS count FROM ask_statuses s
    WHERE s.ask = a.slug AND ${answerSql("s.status")} AND ${notTest("s.notable_person_id")} GROUP BY s.status
  ) c), '{}') AS counts`;

/**
 * Every ask's letters, each source grouped by ask once and joined to the
 * ask `a`, rather than read again for each ask: its letters' first and last
 * times and how many people who aren't test politicians replied (`h`), and
 * how many such people a letter put it to (`wt`, askingLetters) and how
 * many are invited (`inv`, standings). A letter puts its campaign's ask, or
 * its mailing's.
 */
const LETTERS_BY_ASK = `
  LEFT JOIN (
    SELECT coalesce(c.ask, m.ask) AS ask, min(coalesce(l.sent_at, l.created_at)) AS first,
      max(coalesce(l.sent_at, l.created_at)) AS last,
      (count(DISTINCT l.notable_person_id) FILTER (WHERE l.replied_at IS NOT NULL AND ${notTest("l.notable_person_id")}))::int AS replied
    FROM letters l
      LEFT JOIN letters_from_supporters s ON s.id = l.id LEFT JOIN campaigns c ON c.slug = s.campaign
      LEFT JOIN letters_from_pauseai p ON p.id = l.id LEFT JOIN mailings m ON m.id = p.mailing_id
    WHERE coalesce(c.ask, m.ask) IS NOT NULL GROUP BY 1
  ) h ON h.ask = a.slug
  LEFT JOIN (
    SELECT w.ask, count(DISTINCT w.id)::int AS people FROM (${askingLetters("true")}) w WHERE ${notTest("w.id")} GROUP BY 1
  ) wt ON wt.ask = a.slug
  LEFT JOIN (
    SELECT i.ask, count(DISTINCT i.id)::int AS people FROM (${standings(() => "true")}) i
    WHERE i.status = '${INVITED}' AND ${notTest("i.id")} GROUP BY 1
  ) inv ON inv.ask = a.slug`;

/**
 * One row's first and last letters' days, in the time zone the parameter
 * `zone` names ("$1"), the organisation's, how many people a letter put it to
 * (askingLetters), those written to who replied, those asked who haven't
 * answered, and the campaigns and mailings that put it: campaigns first,
 * then mailings, the latest of each first. Its counts of people leave out
 * test politicians.
 */
const howAsked = (zone: string) => `
  coalesce(wt.people, 0) AS "writtenTo",
  to_char(h.first AT TIME ZONE ${zone}::text, 'YYYY-MM-DD') AS "firstLetter",
  to_char(h.last AT TIME ZONE ${zone}::text, 'YYYY-MM-DD') AS "lastLetter",
  coalesce(h.replied, 0) AS replied,
  coalesce(inv.people, 0) AS invited,
  (SELECT count(*)::int FROM campaigns c WHERE c.ask = a.slug) AS campaigns,
  (SELECT count(*)::int FROM mailings m WHERE m.ask = a.slug AND m.state <> 'draft') AS mailings,
  (SELECT coalesce(
     json_agg(json_build_object('kind', w.kind, 'href', w.href, 'title', w.title, 'letters', w.letters)
       ORDER BY w.kind, w.last DESC NULLS LAST, w.title),
     '[]')
   FROM (
     SELECT 'campaign' AS kind, '${staffHref.campaigns}/' || c.slug AS href, c.title, max(l.created_at) AS last, count(l.id)::int AS letters
     FROM campaigns c LEFT JOIN letters_from_supporters s ON s.campaign = c.slug LEFT JOIN letters l ON l.id = s.id
     WHERE c.ask = a.slug GROUP BY c.org_id, c.slug
     UNION ALL
     SELECT 'mailing', '${staffHref.mailings}/' || m.id, m.title, max(coalesce(l.sent_at, l.created_at)), count(l.id)::int
     FROM mailings m LEFT JOIN letters_from_pauseai p ON p.mailing_id = m.id LEFT JOIN letters l ON l.id = p.id
     WHERE m.ask = a.slug AND m.state <> 'draft' GROUP BY m.id
   ) w) AS ways`;

/** Where a politician stands on an ask: their answer, or asked and yet to give one. */
export type AskAnswer = {
  politicianId: number;
  name: string;
  /** Whether they're in office, or how they left (notable_people.status, as the shared words name it). */
  personStatus: keyof typeof staffVocabulary.personStatuses;
  constituency: string | null;
  party: string | null;
  /** INVITED for someone asked who hasn't answered. */
  status: RecordedStatus;
  /** What an answer of "other" was, and any other note on it; "" for none. */
  note: string;
};

/**
 * One column of an ask's answers (an answer its kind allows, or INVITED):
 * how many are in it, how many of those are out of office, and the first
 * few of them.
 */
export type AskAnswerGroup = { key: RecordedStatus; total: number; outOfOffice: number; people: AskAnswer[] };

/** An ask's own page: how it was put, and its answers' columns. */
export type AskPageData = AskWithCounts & {
  /** Those invited if there are any, then each answer its kind allows, each with its first few people. */
  groups: AskAnswerGroup[];
};

/** People in a column of an ask's answers. */
const ANSWER_COLUMN_SIZE = 5;

/**
 * The first few who gave `answer` to an ask, by name; or for INVITED, those
 * staff marked so and those a letter asked with nothing recorded (askingLetters),
 * whoever was asked longest ago first, by their last letter or when staff
 * marked them. Each row has how many of all who gave it are out of office.
 */
function answersGiven(slug: string, answer: string) {
  return query<AskAnswer & { outOfOffice: number }>(
    `WITH written AS (
       SELECT w.id, max(w.at) AS at FROM (${askingLetters("true")}) w WHERE w.ask = $1 GROUP BY 1
     )
     SELECT n.id::int AS "politicianId", n.name, n.status AS "personStatus", p.constituency, p.party,
       coalesce(s.status, '${INVITED}') AS status, coalesce(s.note, '') AS note,
       count(*) FILTER (WHERE n.status <> 'in_office') OVER ()::int AS "outOfOffice"
     FROM notable_people n
       LEFT JOIN politicians p ON p.id = n.id
       LEFT JOIN ask_statuses s ON s.notable_person_id = n.id AND s.ask = $1
       LEFT JOIN written w ON w.id = n.id
     WHERE CASE WHEN $2::text = '${INVITED}' THEN coalesce(s.status = '${INVITED}', w.id IS NOT NULL)
       ELSE s.status = $2 END AND ${notTest("n.id")}
     ORDER BY CASE WHEN $2::text = '${INVITED}' THEN coalesce(w.at, s.updated_at) END, n.name COLLATE english
     LIMIT ${ANSWER_COLUMN_SIZE}`,
    [slug, answer],
  );
}

/** The ask with `slug`, for its page, with the first few people of each column; or undefined for none. */
export async function askPageData(slug: string): Promise<AskPageData | undefined> {
  const [ask] = await query<AskWithCounts>(
    `SELECT ${ASK_COLUMNS}, ${ANSWER_COUNTS}, ${howAsked("$2")}
     FROM asks a ${LETTERS_BY_ASK} WHERE a.slug = $1`,
    [slug, (await currentOrganisation()).timeZone],
  );
  if (!ask) return undefined;
  // Those invited first, if there are any, as being asked comes before an answer.
  const columns = [
    ...(ask.invited ? [{ key: INVITED, total: ask.invited }] : []),
    ...ASK_STATUSES[ask.kind].map((key) => ({ key, total: ask.counts[key] ?? 0 })),
  ];
  const groups = await Promise.all(
    columns.map(async ({ key, total }) => {
      const people = await answersGiven(slug, key);
      return { key, total, outOfOffice: people[0]?.outOfOffice ?? 0, people };
    }),
  );
  return { ...ask, groups };
}
