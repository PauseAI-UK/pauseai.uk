import "server-only";
import type { ChangeSort } from "./list-search";
import { windowStart } from "@/lib/time-windows";
import type { SortSpec } from "@/lib/staff-sort";
import { auditActions, CAMPAIGN_TITLES, type AuditEntry, type CampaignTitles } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { sql, type Sql } from "@/lib/server/sql.server";

// The audit log as its page reads it (lib/server/audit.server.ts writes it):
// a page of entries, each with whom it's about, and the filters' choices.

/** Someone an entry is about, while they're still here: their ID, and their name if they have one. */
export type Named = { id: number; name: string | null };

/** Someone in the waiting room an entry is about, while they're still here: their WhatsApp name, if any, and number. */
export type WaitingNamed = Named & { number: string; supporter: number | null };

/**
 * What else an entry is about, while it's still here, for a link to its
 * page: a broadcast or mailing (its ID); a reply to a broadcast's copy (the
 * broadcast, and the copy as `in`) or to a mailing's letter (the mailing,
 * and the letter as `in`); an ask or campaign (its slug); a conference (its
 * ID); an event (Luma's ID); or a staff account (its email). Named by what
 * its page is called. A reply also has whom it's from (`who`), the supporter
 * or politician, while they're here, else it's named by the copy's name or
 * address; and a bed decision, the supporter who signed up.
 */
export type Linked = { id: number | string; in?: number; name: string; who?: Named | null };

/** An entry for the audit log's page, with the politician, supporter, person in the waiting room or else what it's about. */
export type LoggedChange = AuditEntry & {
  politician: Named | null;
  supporter: Named | null;
  waiting: WaitingNamed | null;
  linked: Linked | null;
  /** The titles of the campaigns it names by slug (CAMPAIGN_TITLES). */
  campaignTitles: CampaignTitles;
};

/** Each kind of thing an entry can be about beyond whom (Linked), and how it's found from what the entry logged. */
const LINKED = `CASE
  WHEN a.action IN (${auditActions(
    "create mailing",
    "schedule mailing",
    "reschedule mailing",
    "stop mailing",
    "delete mailing",
    "start mailing",
    "finish mailing",
    "create broadcast",
    "change broadcast consent",
    "submit broadcast template",
    "withdraw broadcast template",
    "delete broadcast template",
    "schedule broadcast",
    "stop broadcast",
    "resume broadcast",
    "change broadcast times",
    "change rolling broadcast times",
    "unschedule broadcast",
  )}) THEN (SELECT json_build_object('id', m.id, 'name', m.title) FROM mailings m
    WHERE m.id = (a.details->>'id')::bigint)
  WHEN a.action IN (${auditActions("deal with reply", "answer reply", "react to reply", "record opt-out")})
    THEN (SELECT json_build_object('id', c.mailing_id, 'in', c.id,
        'name', coalesce(nullif(c.merge_values->>'name', ''), c.address),
        'who', (SELECT json_build_object('id', s.id, 'name', s.name) FROM supporters_listed s WHERE s.id = c.supporter_id))
      FROM broadcast_replies r JOIN broadcast_messages c ON c.id = r.message_id
      WHERE r.id = (a.details->>'replyId')::bigint)
  WHEN a.action IN (${auditActions("nothing to do on letter reply", "answer letter reply")})
    THEN (SELECT json_build_object('id', p.mailing_id, 'in', l.id, 'name', n.name,
        'who', json_build_object('id', n.id, 'name', n.name))
      FROM letters l JOIN letters_from_pauseai p USING (id) JOIN notable_people n ON n.id = l.notable_person_id
      WHERE l.id = (a.details->>'letterId')::bigint)
  WHEN a.action IN (${auditActions("add ask", "edit ask", "delete ask")})
    THEN (SELECT json_build_object('id', s.slug, 'name', s.title) FROM asks s WHERE s.slug = a.details->>'slug')
  WHEN a.action IN (${auditActions("add campaign", "edit campaign", "delete campaign", "set second send")})
    THEN (SELECT json_build_object('id', c.slug, 'name', c.title) FROM campaigns c WHERE c.slug = a.details->>'slug')
  WHEN a.action IN (${auditActions("add conference", "edit conference", "decide conference place")})
    THEN (SELECT json_build_object('id', c.id, 'name', c.name) FROM conferences c WHERE c.slug = a.details->>'slug')
  WHEN a.action IN (${auditActions("decide conference bed")})
    THEN (SELECT json_build_object('id', c.id, 'name', c.name,
        'who', (SELECT json_build_object('id', p.id, 'name', p.name)
          FROM conference_signups s JOIN supporter_links k ON k.form_entry_id = s.entry_id
            JOIN supporters_listed p ON p.id = k.supporter_id
          WHERE s.id = (a.details->>'signup')::bigint))
      FROM conferences c WHERE c.slug = a.details->>'slug')
  WHEN a.action IN (${auditActions("set event owner", "set event doc")})
    THEN (SELECT json_build_object('id', e.id, 'name', e.name) FROM luma_events e WHERE e.id = a.details->>'eventId')
  WHEN a.action IN (${auditActions("add staff account", "set staff permissions", "remove staff account", "set deals with", "end staff sessions")})
    THEN (SELECT json_build_object('id', s.email, 'name', s.email) FROM staff_accounts s
      WHERE s.email = lower(a.details->>'email'))
END`;

/** The ID of the supporter an entry is about. */
const SUPPORTER_ID = `(CASE WHEN a.action = ${auditActions("view supporter")} THEN a.details->>'id' ELSE a.details->>'supporterId' END)::bigint`;

/** The ID of the person in the waiting room an entry is about. */
const WAITING_ID = `(a.details->>'personId')::bigint`;

/** What a person in the waiting room is found by in a search: their WhatsApp name, or else their number. */
const WAITING_NAME = `coalesce(nullif(w.profile_name, ''), w.number)`;

/** Entries on a page of the audit log. */
export const AUDIT_PAGE_SIZE = 100;

/** Which entries the log's page shows, and in what order. */
export type ChangesFilter = {
  /** Over who and what, the details as logged, and the name of whom it's about. */
  search?: string;
  actor?: string[];
  action?: string[];
  /** Only those of the last so many days. */
  days?: number;
  /** Those with none of these. */
  not?: { actor?: string[]; action?: string[] };
  sort?: SortSpec<ChangeSort>;
  page?: number;
};

/** Each sort's column in the query. */
const SORT_COLUMNS: Record<ChangeSort, string> = { day: "a.at", actor: "a.actor", action: "a.action" };

/** A page of the audit log and how many entries and pages it has. */
export type ChangesPage = { changes: LoggedChange[]; total: number; pages: number; pageSize: number };

/**
 * A page of the entries a filter finds, newest first unless it says
 * otherwise, each with whom it's about (LoggedChange); with a `limit` of null, every one,
 * for a download. Only admins see the log, and they see every entry. Whom
 * it's about is looked up for the page's entries only, not every one before
 * them.
 */
export async function recentChanges(
  { search, actor, action, days, not, sort = { key: "day", dir: "desc" }, page = 1 }: ChangesFilter = {},
  limit: number | null = AUDIT_PAGE_SIZE,
): Promise<ChangesPage> {
  const conditions: Sql[] = [];
  if (search) {
    const like = sql`${`%${search}%`}`;
    conditions.push(
      sql`a.actor ILIKE ${like} OR a.action ILIKE ${like} OR a.details::text ILIKE ${like}
        OR a.politician_id IN (SELECT n.id FROM notable_people n WHERE n.name ILIKE ${like})
        OR ${sql.raw(SUPPORTER_ID)} IN (SELECT s.id FROM supporters_listed s WHERE s.name ILIKE ${like})
        OR ${sql.raw(WAITING_ID)} IN (SELECT w.id FROM waiting_room w WHERE ${sql.raw(WAITING_NAME)} ILIKE ${like})`,
    );
  }
  if (actor) conditions.push(sql`a.actor = ANY(${actor})`);
  if (action) conditions.push(sql`a.action = ANY(${action})`);
  if (not?.actor) conditions.push(sql`a.actor <> ALL(${not.actor})`);
  if (not?.action) conditions.push(sql`a.action <> ALL(${not.action})`);
  if (days) conditions.push(sql`a.at >= ${windowStart(days)}`);
  const where = sql.where(conditions);
  const order = sql.raw(`${SORT_COLUMNS[sort.key]} ${sort.dir === "asc" ? "ASC" : "DESC"}, a.at DESC, a.id DESC`);
  const [{ total }] = await query<{ total: number }>(sql`SELECT count(*)::int AS total FROM audit_log a ${where}`);
  const changes = await query<LoggedChange>(
    sql`SELECT a.id::int AS id, a.at, a.actor, a.action, a.details,
       (SELECT json_build_object('id', p.id, 'name', p.name) FROM notable_people p
        WHERE p.id = a.politician_id) AS politician,
       (SELECT json_build_object('id', s.id, 'name', s.name) FROM supporters_listed s
        WHERE s.id = ${sql.raw(SUPPORTER_ID)}) AS supporter,
       (SELECT json_build_object('id', w.id, 'name', nullif(w.profile_name, ''), 'number', w.number,
          'supporter', (SELECT k.supporter_id FROM supporter_links k WHERE k.form_entry_id = w.entry_id))
        FROM waiting_room w WHERE w.id = ${sql.raw(WAITING_ID)}) AS waiting,
       ${sql.raw(LINKED)} AS linked, ${sql.raw(CAMPAIGN_TITLES)} AS "campaignTitles"
     FROM (SELECT a.* FROM audit_log a ${where} ORDER BY ${order} LIMIT ${limit} OFFSET ${(page - 1) * (limit ?? 0)}) a ORDER BY ${order}`,
  );
  return { changes, total, pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)), pageSize: AUDIT_PAGE_SIZE };
}

/** Everyone in the log and everything they've done: the log's filters' choices. */
export async function changeChoices(): Promise<{ actors: string[]; actions: string[] }> {
  const [choices] = await query<{ actors: string[]; actions: string[] }>(
    `SELECT coalesce(array_agg(DISTINCT a.actor ORDER BY a.actor), '{}') AS actors,
       coalesce(array_agg(DISTINCT a.action ORDER BY a.action), '{}') AS actions
     FROM audit_log a`,
  );
  return choices;
}
