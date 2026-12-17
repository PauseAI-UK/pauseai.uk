import "server-only";
import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/jobs/cron.server";
import { NIGHTLY, organisationsRunning, TRY_AGAIN, type ImportJob } from "@/lib/import-runs";
import { parseJsonIfAny } from "@/lib/server/json.server";
import { ORGANISATIONS, type Organisation } from "@/lib/organisations";
import { currentOrganisation, inOrganisation } from "@/lib/server/organisation.server";
import { within } from "@/lib/server/outside-services/deadlines.server";
import { withAnotherTry } from "@/lib/server/another-try.server";
import { note } from "@/lib/server/problems.server";
import { waitingForKeys } from "./job-keys.server";
import { runOnce, type RunJob } from "./job-run.server";

/**
 * The organisation the run is for, who the call says started it, whether
 * it's marked running already, and whether another try comes after it if
 * it goes wrong in ways that pass by themselves. A call with no body is the
 * schedule's, and one that names no organisation is for its address's.
 */
type Start = { organisation: Organisation; startedBy: string; marked: boolean; again: boolean };

/**
 * How long a job's call has to do its work in: what a binding asks again
 * within (OutsideBinding.ask()). Netlify stops the call at 30 seconds, which
 * leaves the last few to keep the run.
 */
const CALL_MS = 25_000;

/** What the call's body says, or undefined if it isn't that. */
async function startOf(request: Request): Promise<Start | undefined> {
  const text = await request.text();
  const said = text ? parseJsonIfAny(text) : {};
  if (typeof said !== "object" || said === null) return undefined;
  const { org, startedBy = NIGHTLY, marked = false, again = false } = said as Record<string, unknown>;
  const organisation = org === undefined ? await currentOrganisation() : ORGANISATIONS.find(({ id }) => id === org);
  if (!organisation || typeof startedBy !== "string" || typeof marked !== "boolean" || typeof again !== "boolean")
    return undefined;
  return { organisation, startedBy, marked, again };
}

/**
 * The POST handler of a job's route, /api/cron/<job>, which runs it with
 * `run`. The background function that runs every job
 * (netlify/functions/run-job-background) calls it, with who started the
 * run, the schedule or a staff member (lib/jobs/start-job.server.ts), and
 * for which organisation, which has to be one the job runs for (its
 * `runsFor`, lib/import-runs.ts), within CALL_MS. It answers with what the
 * run did, or TRY_AGAIN for a run kept as tried again (asRun in
 * lib/server/import-runs.server.ts), failed or not, which the background
 * function runs again a little later. A run the schedule starts for a job
 * waiting for a key (./job-keys.server.ts) doesn't run, and answers that
 * it's waiting, so the job doesn't fail each time before its key is
 * pasted; one staff start runs all the same.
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
    const { triedAgain, outcome } = await withAnotherTry(start.again, () =>
      within(CALL_MS, () =>
        inOrganisation(start.organisation, async () =>
          start.startedBy === NIGHTLY && (await waitingForKeys([job])).length > 0
            ? { waitingForKey: true }
            : runOnce(job, run, start.startedBy, request, start),
        ),
      ),
    );
    if (triedAgain) {
      // Kept on the run, and asked again: Netlify's log has it in words, as it would have it thrown.
      if (outcome.status === "rejected") note(`${job} is tried again after:`, outcome.reason);
      return NextResponse.json(TRY_AGAIN);
    }
    if (outcome.status === "rejected") throw outcome.reason;
    return NextResponse.json(outcome.value);
  };
}
