import "server-only";
import { config } from "@/lib/server/config.server";
import { NIGHTLY } from "@/lib/import-runs";
import { apiAddressIfKnown } from "@/lib/site-url.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { type JobStart, RUN_JOB } from "@/netlify/scheduled";
import { orFallback } from "./fallback.server";
import { notSet, refusal } from "./outside-failure.server";
import { noFake } from "@/lib/server/fixtures/fakes/none";
import { OutsideBinding } from "./outside-binding.server";
import { netlifyFunctionProblems } from "@/lib/server/outside-services/netlify-functions-copy";

class NetlifyFunctions extends OutsideBinding {
  readonly service = "netlify";
  /** The deploy's own address, which Netlify gives. */
  readonly hosts = null;
  /** A fixture build has no functions to start (hasJobFunction()). */
  readonly fake = noFake;
  /** The secret the function and the jobs' routes check, which it hands on. */
  readonly keyFrom = { setting: "CRON_SECRET", read: () => config.cronSecret };
}

const netlify = new NetlifyFunctions();

/** Whether this build has Netlify's functions to start, with the secret they need and its own address to start them at: none Netlify didn't make. */
export function hasJobFunction(): boolean {
  return !config.localBuild && Boolean(config.cronSecret) && apiAddressIfKnown() !== undefined;
}

/**
 * Starts the background function that runs every job on Netlify
 * (netlify/functions/run-job-background), on this deploy, which answers
 * at once. It's started at the deploy's address that serves the jobs'
 * routes (apiAddressIfKnown()), and told to have the site run the job
 * there, whichever organisation's pages the run was asked from: that
 * organisation is the start's `org`, and its own address may serve no
 * job's route. Throws an OutsideFailure if it doesn't start.
 */
export async function startJobFunction(start: Omit<JobStart, "site">): Promise<void> {
  const site = apiAddressIfKnown();
  if (!site) throw notSet("netlify", "SITE_ORIGIN");
  const res = await netlify.ask(new URL(`/.netlify/functions/${RUN_JOB}`, site).toString(), {
    method: "POST",
    // A second start would run the job a second time, as the first is marked running for it.
    repeat: "once",
    headers: { Authorization: `Bearer ${await netlify.key()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...start, site } satisfies JobStart),
  });
  // A background function answers 202 as it starts.
  if (res.status !== 202) throw refusal("netlify", res);
}

/**
 * Starts the Luma import, as its schedule would, for the organisation in
 * hand, so what was just done on Luma is copied without waiting for the next run. A build without
 * Netlify's functions does nothing. Never throws: the next scheduled run
 * copies it anyway.
 */
export async function startLumaImport(): Promise<void> {
  if (!hasJobFunction()) return;
  const { id } = await currentOrganisation();
  await orFallback(netlifyFunctionProblems.lumaImportNotStarted(), undefined, () =>
    startJobFunction({ job: "import-luma", org: id, startedBy: NIGHTLY }),
  );
}
