import "server-only";
import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/jobs/cron.server";
import { NIGHTLY, type ImportJob } from "@/lib/import-runs";
import { parseJsonIfAny } from "@/lib/server/json.server";
import { runOnce, type RunJob } from "./job-run.server";

/** Who the call says started the run, and whether it's marked running already; a call with no body is the schedule's. */
type Start = { startedBy: string; marked: boolean };

/** What the call's body says, or undefined if it isn't that. */
async function startOf(request: Request): Promise<Start | undefined> {
  const text = await request.text();
  if (!text) return { startedBy: NIGHTLY, marked: false };
  const said = parseJsonIfAny(text);
  if (typeof said !== "object" || said === null) return undefined;
  const { startedBy = NIGHTLY, marked = false } = said as Partial<Record<keyof Start, unknown>>;
  return typeof startedBy === "string" && typeof marked === "boolean" ? { startedBy, marked } : undefined;
}

/**
 * The POST handler of a job's route, /api/cron/<job>, which runs it with
 * `run`. The background function that runs every job
 * (netlify/functions/run-job-background) calls it, with who started the
 * run: the schedule or a staff member (lib/jobs/start-job.server.ts). It
 * answers with what the run did.
 *
 * Each job has a route of its own, importing only that job's code, so a
 * storyboard flow that runs one job reaches only that job's modules
 * (scripts/storyboard-reach.mjs). `run` is the job's entry in RUNS
 * (lib/jobs/jobs.server.ts), written the same (tests/checks/cron-runs.test.ts).
 */
export function jobRoute(job: ImportJob, run: RunJob): (request: Request) => Promise<Response> {
  return async (request) => {
    if (!isCronRequest(request)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
    const start = await startOf(request);
    if (!start) return NextResponse.json({ error: "Not a job's start" }, { status: 400 });
    return NextResponse.json(await runOnce(job, run, start.startedBy, request, start));
  };
}
