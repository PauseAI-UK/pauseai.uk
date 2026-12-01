import "server-only";
import { POLITICIAN_IMPORT_JOBS, type PoliticianImportJob } from "@/lib/import-runs";
import { query } from "@/lib/server/db.server";
import { latestRuns } from "@/lib/server/import-run-lists.server";
import type { DashboardAction } from "./dashboard";

// What needs a person, at the top of the dashboard: each import held for a
// decision, any import whose newest run failed, mail in the letters inbox a read couldn't
// handle.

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

/** What waits for a person now. */
export async function needsAPerson(): Promise<DashboardAction[]> {
  const [held, imports] = await Promise.all([heldImports(), latestRuns()]);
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
  return [...held, ...failed, ...inbox];
}
