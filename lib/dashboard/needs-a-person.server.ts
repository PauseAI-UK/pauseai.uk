import "server-only";
import { POLITICIAN_IMPORT_JOBS, type PoliticianImportJob } from "@/lib/import-runs";
import { query } from "@/lib/server/db.server";
import { latestRuns } from "@/lib/server/import-run-lists.server";
import type { DashboardAction } from "./dashboard";

// What needs a person, at the top of the dashboard: each import held for a
// decision, any import whose newest run failed, mail in the letters inbox a read couldn't
// handle, and replies to broadcasts waiting to be checked.

/** Every import of a body's members still held for a decision, oldest first. */
async function heldImports(): Promise<DashboardAction[]> {
  const rows = await query<{ job: PoliticianImportJob; at: Date; added: number; left: number; changed: number }>(
    `SELECT job, at, jsonb_array_length(result->'changes'->'added')::int AS added,
            jsonb_array_length(result->'changes'->'left')::int AS left,
            jsonb_array_length(result->'changes'->'changed')::int AS changed
     FROM import_runs WHERE job = ANY($1::text[]) AND status = 'held' ORDER BY at, id`,
    [POLITICIAN_IMPORT_JOBS],
  );
  return rows.map((row) => ({ kind: "held-import", ...row }));
}

/** Replies to broadcasts waiting for staff, by email or text: each broadcast with any, its title and how many, the oldest waiting first. */
async function broadcastReplies(): Promise<DashboardAction[]> {
  const waiting = await query<{ count: number; broadcastId: number; title: string }>(
    `SELECT count(*)::int AS count, m.id::int AS "broadcastId", m.title
     FROM broadcast_replies r JOIN broadcast_messages c ON c.id = r.message_id JOIN mailings m ON m.id = c.mailing_id
     WHERE r.outcome IS NULL AND NOT r.automatic
     GROUP BY m.id ORDER BY min(r.received_at), m.id`,
  );
  return waiting.map((broadcast) => ({ kind: "broadcast-replies", ...broadcast }));
}

/** What waits for a person now. */
export async function needsAPerson(): Promise<DashboardAction[]> {
  const [held, imports, replies] = await Promise.all([heldImports(), latestRuns(), broadcastReplies()]);
  const failed: DashboardAction[] = imports.flatMap((run) =>
    run?.status === "failed" ? [{ kind: "failed-import", job: run.job, at: run.at, error: run.error }] : [],
  );
  // Mail in the letters inbox a read couldn't handle, which waits there for a person.
  const inbox: DashboardAction[] = imports.flatMap((run) =>
    run?.job === "read-gmail" && run.status !== "failed"
      ? run.result.accounts.flatMap((account) =>
          account.notUnderstood?.length
            ? [
                {
                  kind: "letters-inbox" as const,
                  inbox: account.account,
                  count: account.notUnderstood.length,
                  at: run.at,
                },
              ]
            : [],
        )
      : [],
  );
  return [...held, ...failed, ...inbox, ...replies];
}
