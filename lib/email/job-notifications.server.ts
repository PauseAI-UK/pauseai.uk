import "server-only";
import { importRunsCopy, jobTitle } from "@/lib/import-runs-copy";
import { runWentWrong, type RunAlert } from "@/lib/server/import-runs.server";
import { importPath, type ImportJob } from "@/lib/import-runs";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { notify } from "./notify.server";
import { defineKind, ended, type OpenKind, type OpenNotification } from "@/lib/notifications/records.server";

// A scheduled job's run going wrong, as notifications: one that failed, and
// one that reported problems its run before didn't. Each ends once the
// job's newest run no longer does, and is about the job by its name.

/** A job: its title, its page, and how its newest run went wrong, if it did. */
async function jobOf({ facts }: Pick<OpenNotification, "facts">) {
  const job: ImportJob = facts.job!;
  const title = jobTitle(job, await currentOrganisation());
  return { job, title, path: importPath(job), wrong: await runWentWrong(job) };
}

const words = importRunsCopy.notifications;

/** Ends each of `open` whose job's newest run isn't `still`: failed, or with problems. */
async function endUnless(open: OpenNotification[], kind: OpenKind["kind"], still: "failed" | "problems") {
  for (const { facts } of open) {
    const { wrong } = await jobOf({ facts });
    const now = wrong && ("error" in wrong ? "failed" : "problems");
    if (now !== still) await ended(kind, { job: facts.job! });
  }
}

/** A job's newest run failed, with its error: open until one works. */
export const jobFailed = defineKind({
  kind: "job-failed",
  look: jobOf,
  words: ({ title, path, wrong }) =>
    wrong && "error" in wrong
      ? {
          title: words.importFailed.title(title),
          detail: words.importFailed.detail,
          action: words.see,
          href: path,
          extra: [words.importFailed.error(wrong.error)],
        }
      : null,
  sweep: (open) => endUnless(open, "job-failed", "failed"),
});

/** A job's newest run reported problems its run before didn't, a line each: open until a run reports none. */
export const jobProblems = defineKind({
  kind: "job-problems",
  look: jobOf,
  words: ({ title, path, wrong }) =>
    wrong && "problems" in wrong
      ? {
          title: words.importProblems.title(title),
          detail: words.importProblems.detail,
          action: words.see,
          href: path,
          extra: wrong.problems.map((problem) => `- ${problem}`),
        }
      : null,
  sweep: (open) => endUnless(open, "job-problems", "problems"),
});

/**
 * What every job hands the import log (asRun in
 * lib/server/import-runs.server.ts), told of each run: ends the job's
 * notifications the run no longer bears out, and for one gone wrong in a
 * new way, ends its old one and opens one afresh, emailed with the link to
 * the job's page.
 */
export const alertStaffOfRun: RunAlert = async ({ job, wrong, isNew }) => {
  const opening = { failed: jobFailed, problems: jobProblems }[wrong ?? "failed"];
  for (const open of [jobFailed, jobProblems]) {
    if (!wrong || open !== opening || isNew) await ended(open.kind, { job });
  }
  if (wrong && isNew) await notify(opening, { job }, {});
};
