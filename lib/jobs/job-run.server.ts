import "server-only";
import type { ImportJob } from "@/lib/import-runs";
import { startRunning, stopRunning } from "@/lib/server/import-runs.server";

/**
 * What runs a job. `startedBy` is NIGHTLY or the staff member's email, and
 * `request` the scheduled call, for links in alerts; a staff member's run
 * has none. What it returns is what /api/cron/<job> answers: the run's
 * result, or a count of it.
 */
export type RunJob = (startedBy: string, request?: Request) => Promise<unknown>;

/** What a run says when another of its job was going, so it didn't: it keeps no run, as it did nothing. */
export const ANOTHER_RUNNING = { stoppedBy: "running" } as const;

/**
 * Runs `job` with `run`, unless a run of it is going, whoever started that,
 * and says what the run did, or ANOTHER_RUNNING. A failure is kept as a
 * failed run, then thrown on. `request` is the call's, for the links a run
 * emails: the cron route's own, or a Server Action's stand-in
 * (actionRequest). It must be given, even as undefined, so a caller can't
 * forget it and leave a local build unable to say its own address. `marked`
 * is for a run its starter has marked running already, which this run is
 * (startJob in ./start-job.server.ts).
 */
export async function runOnce(
  job: ImportJob,
  run: RunJob,
  startedBy: string,
  request: Request | undefined,
  { marked = false }: { marked?: boolean } = {},
): Promise<unknown> {
  if (!marked && !(await startRunning(job, startedBy))) return ANOTHER_RUNNING;
  try {
    return await run(startedBy, request);
  } finally {
    await stopRunning(job);
  }
}
