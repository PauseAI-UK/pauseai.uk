import "server-only";
import { IMPORT_JOBS, type JobSchedule, jobSchedule, minutesAcross } from "@/lib/import-runs";
import type { TidyingResult } from "@/lib/import-run-types";
import { ADDRESS_ACTIONS } from "@/lib/politicians/address-actions";
import { auditActions } from "@/lib/server/audit.server";
import { tidyErrorsSeen } from "@/lib/oversight/errors-list.server";
import { WRONG_IN_A_ROW } from "@/lib/oversight/health";
import { asRun } from "@/lib/server/import-runs.server";
import { alertStaffOfRun } from "@/lib/email/job-notifications.server";
import { deleteForgottenDrafts } from "@/lib/mailings/drafts.server";
import { deleteExpiredRequests } from "@/lib/open-letters/records.server";
import { query } from "@/lib/server/db.server";
import { sweepEveryKind } from "./notification-sweep.server";

// How long the import log and the audit log keep what they hold, so neither
// grows for ever. Run once a day, by its own scheduled job
// (/api/cron/tidy-logs), which also deletes forgotten mailing drafts,
// old errors and unused links to sign an open letter, and sweeps the notifications where no job that runs more
// often does (sweeperOf() in lib/import-runs.ts).
//
// An import run is kept for a week if its job runs every 5 or 15 minutes or hourly, or a month if it failed
// or had problems, and a month if its job runs nightly or monthly (KEPT). Whatever its schedule, a job's runs
// are kept for as long as the health check's rule looks back: the scheduled times in a row a job has to go
// wrong at before its check is bad (WRONG_IN_A_ROW in lib/oversight/health.ts), which for a monthly job is
// longer than a month. Every job keeps its newest run, however old, as its page shows it, and a held sync is
// kept until someone applies or discards it.
//
// An audit log entry is kept for a month, but for a politician's history
// (politicianHistory in ./politicians.ts): their row added, edited or
// removed, their statuses set, and their address blocked or unblocked. That
// is kept while the politician is.

const JOB = "tidy-logs";

/** How long a schedule's runs are kept, as Postgres writes a length of time: those that went well, and those that failed or had problems. */
const KEPT: Record<JobSchedule, { well: string; wrong: string }> = {
  frequent: { well: "7 days", wrong: "1 month" },
  "quarter-hour": { well: "7 days", wrong: "1 month" },
  hourly: { well: "7 days", wrong: "1 month" },
  nightly: { well: "1 month", wrong: "1 month" },
  monthly: { well: "1 month", wrong: "1 month" },
};

/** An audit log entry `a` that's part of a politician's history, while they're here. */
const POLITICIAN_HISTORY = `(
  (a.action IN (${auditActions("add politician", "edit politician", "remove politician", "set status", ...ADDRESS_ACTIONS)})
    AND EXISTS (SELECT 1 FROM notable_people n WHERE n.id = a.politician_id))
  OR EXISTS (SELECT 1 FROM notable_people n WHERE n.email_lower = a.email_address))`;

/**
 * One run of the tidying, kept in the import log: the logs (below), the
 * mailing drafts nobody wrote anything in, the errors not seen for a
 * month (errors-seen.server.ts), and the requests to sign an open letter
 * whose links have run out.
 */
export async function runTidying(startedBy: string): Promise<TidyingResult> {
  const { result } = await asRun(
    JOB,
    startedBy,
    alertStaffOfRun,
    async () => {
      const errors = await tidyErrorsSeen();
      const [drafts, signingRequests] = [await deleteForgottenDrafts(), await deleteExpiredRequests()];
      const result: TidyingResult = { ...(await tidyLogs()), drafts, errors, signingRequests };
      const anything = result.importRuns + result.auditEntries + drafts + errors + signingRequests > 0;
      return { status: anything ? "ok" : "unchanged", result } as const;
    },
    sweepEveryKind(),
  );
  return result;
}

/** Deletes what the logs no longer keep. Returns how many import runs and audit log entries went. */
export async function tidyLogs(): Promise<{ importRuns: number; auditEntries: number }> {
  const runs = await query(
    `DELETE FROM import_runs r
     USING unnest($1::text[], $2::text[], $3::text[], $4::int[]) AS kept (job, well, wrong, rule_minutes)
     WHERE r.job = kept.job AND r.status <> 'held'
       AND r.id <> (SELECT n.id FROM import_runs n WHERE n.job = r.job ORDER BY n.at DESC, n.id DESC LIMIT 1)
       AND r.at < now() - greatest(
         (CASE WHEN r.status <> 'failed' AND r.problems = '[]'::jsonb THEN kept.well ELSE kept.wrong END)::interval,
         make_interval(mins => kept.rule_minutes))
     RETURNING 1`,
    [
      IMPORT_JOBS,
      IMPORT_JOBS.map((job) => KEPT[jobSchedule(job)].well),
      IMPORT_JOBS.map((job) => KEPT[jobSchedule(job)].wrong),
      IMPORT_JOBS.map((job) => minutesAcross(job, WRONG_IN_A_ROW)),
    ],
  );
  const entries = await query(
    `DELETE FROM audit_log a WHERE a.at < now() - interval '1 month' AND NOT ${POLITICIAN_HISTORY} RETURNING 1`,
  );
  return { importRuns: runs.length, auditEntries: entries.length };
}
