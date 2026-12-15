import "server-only";
import type { ImportJob } from "@/lib/import-runs";
import { importControlAiLetter } from "./controlai-import.server";
import { readGmail } from "./gmail-reading.server";
import { runTidying } from "./log-retention.server";
import { importLuma } from "@/lib/events/luma-import.server";
import { importCivicrm } from "./civicrm-import.server";
import { importControlAiStatement } from "./controlai-statement-import.server";
import { importEdm } from "./edm-import.server";
import { importBodyCounts } from "@/lib/politicians/imports.server";
import { runPressSurvey } from "@/lib/press/survey.server";
import { runSending } from "./sending.server";
import { importPostalCodes } from "./postal-codes-import.server";
import { runOnce, type RunJob } from "./job-run.server";

// What runs each job (lib/import-runs.ts, JOBS), whoever starts it, one run
// of a job at a time: a function that does it as a run of the import log,
// inside asRun() (tests/checks/cron-runs.test.ts), which keeps it. A
// scheduled run comes through the job's own route, /api/cron/<job>, which
// runs the same function (app/api/cron/<job>/route.ts, jobRoute in
// ./job-route.server.ts), called by the background function that runs every
// job (netlify/scheduled.ts), whether its schedule started it or a staff
// member's button did (startJob in ./start-job.server.ts); on a build
// without Netlify's functions, a button's run is the site's own, after it
// answers, and runs through here.

const RUNS: Record<ImportJob, RunJob> = {
  "import-luma": (by) => importLuma(by),
  "import-civicrm": (by) => importCivicrm(by),
  "read-gmail": (by, request) => readGmail(by, request),
  "send-mailings": (by, request) => runSending(by, request),
  "import-parliament": (by) => importBodyCounts("parliament", by),
  "import-scottish-parliament": (by) => importBodyCounts("scottish-parliament", by),
  "import-senedd": (by) => importBodyCounts("senedd", by),
  "import-ni-assembly": (by) => importBodyCounts("ni-assembly", by),
  "import-controlai": (by) => importControlAiLetter(by),
  "import-controlai-statement": (by) => importControlAiStatement(by),
  "import-edm": (by) => importEdm(by),
  "import-press": (by, request) => runPressSurvey(by, request),
  "tidy-logs": (by, request) => runTidying(by, request),
  "import-postal-codes": (by) => importPostalCodes(by),
};

/** Runs a job by its name, as runOnce() does (./job-run.server.ts). */
export function runJob(
  job: ImportJob,
  startedBy: string,
  request: Request | undefined,
  options: { marked?: boolean } = {},
): Promise<unknown> {
  return runOnce(job, RUNS[job], startedBy, request, options);
}
