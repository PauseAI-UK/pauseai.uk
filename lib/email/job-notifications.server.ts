import "server-only";
import { importPath } from "@/lib/import-runs";
import { query } from "@/lib/server/db.server";
import { runWentWrong, type RunAlert } from "@/lib/server/import-runs.server";
import { staffLink } from "./notifications.server";
import { ended, notify, type OpenKind, type OpenNotification } from "./notify.server";
import { emailCopy } from "./copy";

// A scheduled job's run going wrong, as notifications: one that failed, and
// one that reported problems its run before didn't. Each ends once the
// job's newest run no longer does, and is about the job by its name.

/** The newest run's words for a notification of a job's. */
async function words({ facts }: OpenNotification, request: Request | undefined) {
  const wrong = await runWentWrong(facts.job!);
  return wrong && { subject: wrong.subject, text: wrong.body(staffLink(wrong.path, request)) };
}

/** The job's page, for its strip. */
const strip = (open: OpenNotification, detail: string) => ({
  detail,
  action: emailCopy.jobNotifications.see,
  href: importPath(open.facts.job!),
});

/** Ends each of `open` whose job's newest run isn't `still`: failed, or with problems. */
async function endUnless(open: OpenNotification[], kind: OpenKind["kind"], still: "failed" | "problems") {
  for (const { facts } of open) {
    const [newest] = await query<{ failed: boolean }>(
      `SELECT status = 'failed' AS failed FROM import_runs WHERE job = $1 AND result->>'stoppedBy' IS DISTINCT FROM 'running'
       ORDER BY at DESC, id DESC LIMIT 1`,
      [facts.job],
    );
    const wrong = (await runWentWrong(facts.job!)) && (newest.failed ? "failed" : "problems");
    if (wrong !== still) await ended(kind, { job: facts.job! });
  }
}

/** A job's newest run failed: open until one works. */
export const jobFailed: OpenKind = {
  kind: "job-failed",
  message: words,
  sweep: (open) => endUnless(open, "job-failed", "failed"),
  strip: (open) => strip(open, emailCopy.jobNotifications.failedClears),
};

/** A job's newest run reported problems its run before didn't: open until a run reports none. */
export const jobProblems: OpenKind = {
  kind: "job-problems",
  message: words,
  sweep: (open) => endUnless(open, "job-problems", "problems"),
  strip: (open) => strip(open, emailCopy.jobNotifications.problemsClears),
};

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
  if (wrong && isNew) await notify(opening, { job }, {}, undefined);
};
