import "server-only";
import { query, type Queryable } from "@/lib/server/db.server";
import type { WatchReason, Watched } from "./watchers";

// Who watches a broadcast, mailing, campaign or conference: the staff an email about it
// is copied to. Acting on one starts watching it, beside the action's audit
// log entry.

/** One staff member watching something, and why they started. */
export type Watcher = { email: string; why: WatchReason; since: Date };

/** The column `watched` is kept in, its value, and the query that finds whether it's still there. */
function column(watched: Watched): [name: string, value: number | string, there: string] {
  if ("mailing" in watched) return ["mailing_id", watched.mailing, "SELECT 1 FROM mailings WHERE id = $1"];
  if ("campaign" in watched) return ["campaign_slug", watched.campaign, "SELECT 1 FROM campaigns WHERE slug = $1"];
  return ["conference_id", watched.conference, "SELECT 1 FROM conferences WHERE id = $1"];
}

/**
 * Starts `email` watching `watched` for `why`, unless they are already,
 * when the first reason stays. Only a staff account watches, so a job's
 * name or a removed account watches nothing. Says whether they started.
 */
export async function watch(watched: Watched, email: string, why: WatchReason, db?: Queryable): Promise<boolean> {
  const [name, value] = column(watched);
  const added = await query(
    `INSERT INTO watchers (${name}, email, why)
     SELECT $1, email, $3 FROM staff_accounts WHERE email = lower($2)
     ON CONFLICT DO NOTHING RETURNING 1`,
    [value, email, why],
    db,
  );
  return added.length > 0;
}

/** Stops `email` watching `watched`. Says whether they were. */
export async function stopWatching(watched: Watched, email: string): Promise<boolean> {
  const [name, value] = column(watched);
  const removed = await query(`DELETE FROM watchers WHERE ${name} = $1 AND email = lower($2) RETURNING 1`, [
    value,
    email,
  ]);
  return removed.length > 0;
}

/** Everyone watching `watched`, who started first first. */
export async function watchersOf(watched: Watched): Promise<Watcher[]> {
  const [name, value] = column(watched);
  return query<Watcher>(`SELECT email, why, since FROM watchers WHERE ${name} = $1 ORDER BY since, email`, [value]);
}

/**
 * Everyone watching any of the mailings `mailings` or the campaigns
 * `campaigns`, once each, in order of address: an email's Cc.
 */
export async function watchersOfAny({
  mailings = [],
  campaigns = [],
}: {
  mailings?: number[];
  campaigns?: string[];
}): Promise<string[]> {
  const rows = await query<{ email: string }>(
    `SELECT DISTINCT email FROM watchers
     WHERE mailing_id = ANY($1::bigint[]) OR campaign_slug = ANY($2::text[]) ORDER BY email`,
    [mailings, campaigns],
  );
  return rows.map((row) => row.email);
}

/**
 * Starts `email` watching `watched`, as they pressed Watch, or stops them
 * (`on`). Says whether it's still there to watch.
 */
export async function changeWatching(watched: Watched, email: string, on: boolean): Promise<boolean> {
  const [, value, stillThere] = column(watched);
  const [there] = await query(stillThere, [value]);
  if (!there) return false;
  await (on ? watch(watched, email, "pressed watch") : stopWatching(watched, email));
  return true;
}
