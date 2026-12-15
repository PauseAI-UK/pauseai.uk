import "server-only";
import type { ChangeSort } from "./list-search";
import { windowStart } from "@/lib/time-windows";
import type { SortSpec } from "@/lib/staff-sort";
import { auditActions, type AuditEntry } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { sql, type Sql } from "@/lib/server/sql.server";

// The audit log as its page reads it (lib/server/audit.server.ts writes it):
// a page of entries, each with whom it's about, and the filters' choices.

/** Someone an entry is about, while they're still here: their ID, and their name if they have one. */
export type Named = { id: number; name: string | null };

/** Someone in the waiting room an entry is about, while they're still here: their WhatsApp name, if any, and number. */
export type WaitingNamed = Named & { number: string };

/** An entry for the audit log's page, with the politician, supporter or person in the waiting room it's about. */
export type LoggedChange = AuditEntry & {
  politician: Named | null;
  supporter: Named | null;
  waiting: WaitingNamed | null;
};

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
       (SELECT json_build_object('id', w.id, 'name', nullif(w.profile_name, ''), 'number', w.number) FROM waiting_room w
        WHERE w.id = ${sql.raw(WAITING_ID)}) AS waiting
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
