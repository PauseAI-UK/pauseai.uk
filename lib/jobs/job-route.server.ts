import "server-only";
import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/jobs/cron.server";
import { NIGHTLY, organisationsRunning, type ImportJob } from "@/lib/import-runs";
import { parseJsonIfAny } from "@/lib/server/json.server";
import { ORGANISATIONS, type Organisation } from "@/lib/organisations";
import { currentOrganisation, inOrganisation } from "@/lib/server/organisation.server";
import { runOnce, type RunJob } from "./job-run.server";

/**
 * The organisation the run is for, who the call says started it, and
 * whether it's marked running already. A call with no body is the
 * schedule's, and one that names no organisation is for its address's.
 */
type Start = { organisation: Organisation; startedBy: string; marked: boolean };

/** What the call's body says, or undefined if it isn't that. */
async function startOf(request: Request): Promise<Start | undefined> {
  const text = await request.text();
  const said = text ? parseJsonIfAny(text) : {};
  if (typeof said !== "object" || said === null) return undefined;
  const { org, startedBy = NIGHTLY, marked = false } = said as Record<string, unknown>;
  const organisation = org === undefined ? await currentOrganisation() : ORGANISATIONS.find(({ id }) => id === org);
  if (!organisation || typeof startedBy !== "string" || typeof marked !== "boolean") return undefined;
  return { organisation, startedBy, marked };
}

/**
 * The POST handler of a job's route, /api/cron/<job>, which runs it with
 * `run`. The background function that runs every job
 * (netlify/functions/run-job-background) calls it, with who started the
 * run, the schedule or a staff member (lib/jobs/start-job.server.ts), and
 * for which organisation, which has to be one the job runs for (its
 * `jobs`, lib/organisations.ts). It answers with what the run did.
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
    if (organisationsRunning(job, [start.organisation]).length === 0)
      return NextResponse.json({ error: "Not a job that runs for this organisation" }, { status: 400 });
    return NextResponse.json(
      await inOrganisation(start.organisation, () => runOnce(job, run, start.startedBy, request, start)),
    );
  };
}
