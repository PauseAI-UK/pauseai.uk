// Netlify background function (its name ends -background): runs a job,
// started by the job's scheduled function or by a staff member's button
// (netlify/scheduled.ts). It asks the site to run the job, and again while
// the job has more to do, for up to 12 minutes; the next run takes up
// what's left. It asks at the address its start names (JobStart's `site`),
// which whoever started it knows serves the jobs' routes on its own
// deploy. A run that went wrong only in ways that pass by themselves, such as
// a service that didn't answer in time, the site keeps as tried again and
// answers TRY_AGAIN, and this asks it again after a wait, longer each time
// (AGAIN_AFTER_MS), while there's time: the last try is the one staff are
// emailed about if it goes wrong too. A run started while another of its
// job is going does nothing, so a scheduled run that comes in the
// meantime takes over.
import { AGAIN_AFTER_MS, askedToTryAgain, carriesOn } from "../../../lib/import-runs";
import { callSite, hasSecret, type JobStart } from "../../scheduled";

/**
 * When to stop asking: short of Netlify's 15 minutes, and of the next run
 * of a job every 15 minutes, which a run still going would turn away, with
 * room for the last call it makes.
 */
const RUN_MS = 12 * 60_000;

export default async function runJobBackground(request: Request): Promise<void> {
  if (!hasSecret(request)) return;
  const start = (await request.json()) as JobStart;
  const until = Date.now() + RUN_MS;
  // Only the first call finds the job marked running by whoever started it; each after marks it itself.
  let marked = start.marked;
  let tries = 0;
  do {
    const wait = AGAIN_AFTER_MS.at(tries);
    const again = wait !== undefined && Date.now() + wait < until;
    const said = JSON.parse(await callSite({ ...start, marked, again })) as object;
    marked = false;
    // Only a try it said would come: the site asks for none it wasn't offered.
    if (again && askedToTryAgain(said)) {
      await new Promise((resolve) => setTimeout(resolve, wait));
      tries++;
      continue;
    }
    if (!carriesOn(start.job, said)) return;
  } while (Date.now() < until);
}
