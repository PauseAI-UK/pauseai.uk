// What the functions in netlify/functions/ share. Every job runs in one
// background function, run-job-background, which can go on for 15 minutes:
// it asks the site to run the job, at /api/cron/<job> (app/api/cron/[job]),
// with CRON_SECRET, and again while the job has more to do (./more-to-do.ts).
// Each job's scheduled function (a folder, so its test can sit beside it
// without becoming a function too) only starts it, on the schedule's behalf,
// once for each organisation that has one of the job's parts, each a run of its own,
// and a job's button on the staff pages starts it on a staff member's
// (lib/jobs/start-job.server.ts). A scheduled function gets 30 seconds, and
// Netlify calls one again when it hasn't answered after about 15, so it
// answers as soon as the background function has started. Scheduled
// functions run only on published production deploys; a background function
// runs on any. URL is set by Netlify; CRON_SECRET by us.
//
// Netlify reads each function's schedule from its source without running
// it, so each is written out in its `config`; scheduled.test.ts checks it
// against how often lib/import-runs.ts says the job runs.
import { NIGHTLY, organisationsRunning, type ImportJob } from "../lib/import-runs";
import { ORGANISATIONS, type Organisation } from "../lib/organisations";

/** The background function that runs every job. */
export const RUN_JOB = "run-job-background";

/**
 * What the background function is started with, and passes on to the site:
 * the job, the id of the organisation it runs for (lib/organisations.ts),
 * who started it (NIGHTLY for its schedule, else a staff member's email),
 * and whether the job is marked running already for its first call, as a
 * staff member's button marks it before starting this.
 */
export type JobStart = { job: string; org: number; startedBy: string; marked?: boolean };

const secret = () => `Bearer ${process.env.CRON_SECRET}`;

/** Asks the site at `origin` to run a job, and gives its answer. Throws if the site fails, for Netlify's log. */
export async function callSite(origin: string, { job, org, startedBy, marked = false }: JobStart): Promise<string> {
  const res = await fetch(`${origin}/api/cron/${job}`, {
    method: "POST",
    headers: { Authorization: secret(), "Content-Type": "application/json" },
    body: JSON.stringify({ org, startedBy, marked }),
  });
  const body = await res.text();
  if (!res.ok) throw new Error(`/api/cron/${job} returned ${res.status}: ${body}`);
  return body;
}

/**
 * A scheduled function: starts the background function, which answers 202
 * at once, to run `job` on its schedule's behalf, for each organisation
 * that has one of the job's parts, of `among`, all at once. Throws if any
 * doesn't start, once each has been tried.
 */
export function startsJob(job: ImportJob, among: readonly Organisation[] = ORGANISATIONS): () => Promise<Response> {
  return async () => {
    const started = await Promise.allSettled(
      organisationsRunning(job, among).map(async ({ id }) => {
        const start: JobStart = { job, org: id, startedBy: NIGHTLY };
        const res = await fetch(`${process.env.URL}/.netlify/functions/${RUN_JOB}`, {
          method: "POST",
          headers: { Authorization: secret(), "Content-Type": "application/json" },
          body: JSON.stringify(start),
        });
        if (res.status !== 202) throw new Error(`${RUN_JOB} returned ${res.status} for organisation ${id}`);
      }),
    );
    const failed = started.flatMap((each) => (each.status === "rejected" ? [each.reason as unknown] : []));
    if (failed.length) throw new AggregateError(failed, `${RUN_JOB} didn't start for every organisation`);
    return new Response("Started");
  };
}

/**
 * Whether a call to the background function is ours, with CRON_SECRET. A
 * background function answers 202 at once, whoever calls it, so it does
 * nothing for a call without it, or when none is set.
 */
export function hasSecret(request: Request): boolean {
  return Boolean(process.env.CRON_SECRET) && request.headers.get("authorization") === secret();
}
