import "server-only";
import { importPath, type ImportJob } from "@/lib/import-runs";
import type { AnyImportRun, ImportRunStatus } from "@/lib/import-run-types";
import { query } from "./db.server";
import { COLUMNS, RUN_LASTS } from "./import-run-lists.server";
import { type Problem, problemKey, problemSaid } from "@/lib/problems";
import { keptError } from "./problems.server";
import { currentRun, inRun } from "./run-store.server";
import { importRunsCopy } from "@/lib/import-runs-copy";

// One log of every run of every job (lib/import-runs.ts, JOBS). Each run is
// a row: when, who started it, how it ended, why it failed, what went wrong
// along the way (problems.server.ts), and the job's own account of what it found.
// Failures are kept too, so each job's page under /staff/scheduled-jobs can
// say what went wrong, and so are runs that changed nothing, so it can say
// when the job last ran. Each job's page lists all of its runs. The types
// are in lib/import-runs.ts, for the components. What runs each job, one
// run of it at a time, is lib/jobs/jobs.server.ts. What reads the log is
// ./import-run-lists.server.ts.

/** Keeps a run that ended, with the problems it reported, and returns its ID. */
export async function recordRun(
  job: ImportJob,
  startedBy: string,
  status: Exclude<ImportRunStatus, "failed">,
  result: object,
): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    "INSERT INTO import_runs (job, started_by, status, result, problems) VALUES ($1, $2, $3, $4, $5) RETURNING id::int AS id",
    [job, startedBy, status, JSON.stringify(result), JSON.stringify(currentRun()?.problems ?? [])],
  );
  return id;
}

/** Keeps a run that failed, with why, and the problems it reported before it did. */
export async function recordFailure(job: ImportJob, startedBy: string, error: unknown): Promise<number> {
  const [{ id }] = await query<{ id: number }>(
    "INSERT INTO import_runs (job, started_by, status, failure, problems) VALUES ($1, $2, 'failed', $3, $4) RETURNING id::int AS id",
    [job, startedBy, JSON.stringify(keptError(error)), JSON.stringify(currentRun()?.problems ?? [])],
  );
  return id;
}

/** How a run that didn't fail ended, and the job's own account of what it found, to keep. A job may add more, for its caller. */
export type Ran<Result extends object = object> = { status: Exclude<ImportRunStatus, "failed">; result: Result };

/**
 * What's told of each run of `job` kept: whether it failed, had problems
 * or went right (`wrong`), and whether that's new, as the run before
 * didn't. The sending layer's is alertStaffOfRun
 * (lib/email/job-notifications.server.ts), which every job hands to asRun,
 * as the import log is below the sending layer.
 */
export type RunAlert = (run: { job: ImportJob; wrong: "failed" | "problems" | null; isNew: boolean }) => Promise<void>;

/**
 * Does a job's work as a run, and keeps it: how it ended and what it found,
 * as the work says, with what it reported along the way with problem(). A
 * failure is kept as a failed run, with those problems, and thrown on, for
 * the caller to log. Once it's kept, `alert` is told how it went, and
 * whether it failed or had problems that the run before didn't (below).
 */
export async function asRun<Done extends Ran>(
  job: ImportJob,
  startedBy: string,
  alert: RunAlert,
  work: () => Promise<Done>,
): Promise<Done> {
  let recorded: number | undefined;
  try {
    return await inRun(async () => {
      let done: Done;
      try {
        done = await work();
      } catch (error) {
        recorded = await recordFailure(job, startedBy, error);
        throw error;
      }
      recorded = await recordRun(job, startedBy, done.status, done.result);
      return done;
    });
  } finally {
    if (recorded) await alertIfNew(job, recorded, alert);
  }
}

/** The problems of a run that its alert is about: those without an alert of their own. */
function untold(run: AnyImportRun): Problem[] {
  return run.problems.filter((p) => !p.told);
}

/**
 * What a run went wrong with, as the alert tells it apart from the run
 * before: that it failed, or each of its problems, by its code, whatever
 * its values, and by its sentence, which is all that one kept before
 * problems had codes is known by.
 */
function wentWrong(run: AnyImportRun | undefined): string[] {
  if (!run) return [];
  if (run.status === "failed") return ["failed"];
  return untold(run).flatMap((p) => [problemKey(p), p.what]);
}

/**
 * Tells `alert` about run `id`, and whether it went wrong in a way the
 * run before didn't: a failure, or a problem by its code. A job failing every
 * hour, or stuck on the same problem, says so once; it says so again once a
 * run has gone right, or when something new goes wrong. A run kept, from
 * before one run went at a time, as having stopped because another was
 * going did nothing, so isn't the run before.
 */
async function alertIfNew(job: ImportJob, id: number, alert: RunAlert): Promise<void> {
  const [run, before] = await query<AnyImportRun>(
    `SELECT ${COLUMNS} FROM import_runs
     WHERE job = $1 AND (id = $2 OR (id < $2 AND result->>'stoppedBy' IS DISTINCT FROM 'running'))
     ORDER BY at DESC, id DESC LIMIT 2`,
    [job, id],
  );
  const already = new Set(wentWrong(before));
  const isNew =
    run.status === "failed"
      ? !already.has("failed")
      : untold(run).some((p) => !already.has(problemKey(p)) && !already.has(p.what));
  const wrong = run.status === "failed" ? "failed" : untold(run).length ? "problems" : null;
  await alert({ job, wrong, isNew });
}

/**
 * What staff are told of `job`'s newest run, a run kept as having stopped
 * because another was going left out: that it failed, with its error, or
 * its problems, each by its words and what it said; and its page. Null for
 * one that went right.
 */
export async function runWentWrong(
  job: ImportJob,
): Promise<{ subject: string; path: string; body: (link: string) => string } | null> {
  const [run] = await query<AnyImportRun>(
    `SELECT ${COLUMNS} FROM import_runs WHERE job = $1 AND result->>'stoppedBy' IS DISTINCT FROM 'running'
     ORDER BY at DESC, id DESC LIMIT 1`,
    [job],
  );
  const title = importRunsCopy.jobTitles[job];
  const path = importPath(job);
  if (run?.status === "failed") {
    const words = importRunsCopy.notifications.importFailed;
    return { subject: words.subject(title), path, body: (link) => words.body(title, run.error, link) };
  }
  const problems = run ? untold(run) : [];
  if (problems.length === 0) return null;
  const words = importRunsCopy.notifications.importProblems;
  const lines = problems.map((p) => `- ${[p.what, problemSaid(p)].filter(Boolean).join(" ")}`);
  return { subject: words.subject(title), path, body: (link) => words.body(title, lines, link) };
}

/**
 * Marks `job` running, unless a run of it is going, and says whether this
 * one may go: one run of a job at a time, whoever starts it, its schedule or
 * a staff member. The table is named for when only staff presses took it.
 */
export async function startRunning(job: ImportJob, startedBy: string): Promise<boolean> {
  const taken = await query(
    `INSERT INTO job_presses (job, started_by) VALUES ($1, $2)
     ON CONFLICT (job) DO UPDATE SET started_by = $2, started_at = now()
     WHERE job_presses.started_at <= now() - interval '${RUN_LASTS}' RETURNING job`,
    [job, startedBy],
  );
  return taken.length > 0;
}

/** Marks a run of `job` ended. */
export async function stopRunning(job: ImportJob): Promise<void> {
  await query("DELETE FROM job_presses WHERE job = $1", [job]);
}
