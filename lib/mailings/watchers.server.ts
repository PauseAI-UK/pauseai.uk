import "server-only";
import { query, type Queryable } from "@/lib/server/db.server";
import type { WatchReason } from "./watchers";

// Who watches a mailing or broadcast: the staff told of what happens to it.
// Acting on one starts watching it, beside the action's audit log entry, and
// the email about it goes to them all.

/** One staff member watching a mailing, and why they started. */
export type Watcher = { email: string; why: WatchReason; since: Date };

/**
 * Starts `email` watching mailing `id` for `why`, unless they are already,
 * when the first reason stays. Only a staff account watches, so a job's
 * name or a removed account watches nothing. Says whether they started.
 */
export async function watch(id: number, email: string, why: WatchReason, db?: Queryable): Promise<boolean> {
  const added = await query(
    `INSERT INTO watchers (mailing_id, email, why)
     SELECT $1, email, $3 FROM staff_accounts WHERE email = lower($2)
     ON CONFLICT DO NOTHING RETURNING 1`,
    [id, email, why],
    db,
  );
  return added.length > 0;
}

/** Stops `email` watching mailing `id`. Says whether they were. */
export async function stopWatching(id: number, email: string): Promise<boolean> {
  const removed = await query("DELETE FROM watchers WHERE mailing_id = $1 AND email = lower($2) RETURNING 1", [
    id,
    email,
  ]);
  return removed.length > 0;
}

/** Everyone watching mailing `id`, who started first first. */
export async function watchersOf(id: number): Promise<Watcher[]> {
  return query<Watcher>("SELECT email, why, since FROM watchers WHERE mailing_id = $1 ORDER BY since, email", [id]);
}

/** Everyone watching any of the mailings `ids`, once each, in order of address: an email's Cc. */
export async function watchersOfAny(ids: number[]): Promise<string[]> {
  const rows = await query<{ email: string }>(
    "SELECT DISTINCT email FROM watchers WHERE mailing_id = ANY($1::bigint[]) ORDER BY email",
    [ids],
  );
  return rows.map((row) => row.email);
}
