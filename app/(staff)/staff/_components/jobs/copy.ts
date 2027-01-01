// The words of the scheduled jobs' pages that only they show: the
// overview of every job, and the line each run starts with, with those the
// server uses too (lib/jobs/copy.ts).
import { count } from "@/lib/content/plural";
import type { RunEnding } from "@/lib/import-runs";
import { jobsCopy as wordsTheServerUses } from "@/lib/jobs/copy";

export const jobsCopy = {
  ...wordsTheServerUses,
  // The line every run in the import log starts with (RunBox): how it
  // ended, when, who started it, and for a held MP import, who decided it.
  // A Luma import that left work for later is incomplete in place of done
  // or unchanged.
  runs: {
    status: {
      ok: "Done",
      incomplete: "Incomplete",
      running: "Running",
      problems: "Problems",
      // A run that finished but recorded a problem that means the job isn't doing its work (ProblemTone).
      notWorking: "Not working",
      failed: "Failed",
      unchanged: "Unchanged",
      held: "Held",
      applied: "Applied",
      discarded: "Discarded",
    } satisfies Record<RunEnding | "running", string>,
    by: (who: string) => `by ${who}`,
    // A failed run's error, as it came.
    error: (error: string) => `Error: "${error}"`,
    decidedBy: (who: string) => `decided by ${who}`,
    // A held run discarded as a newer run of its job came after it, as only the newest list can be applied.
    replaced: "replaced by a newer run",
    // Why a held import's Apply or Discard wasn't done, by the server's reason.
    refused: {
      // At the top of the page, when it's held no longer: since the page loaded, someone else applied or
      // discarded it, or a newer run replaced it.
      gone: "This import has already been applied or discarded.",
    },
    // A job's runs that found nothing, gathered into a row, and its routine runs further down, folded into one:
    // the time of the first and the last, and what they were.
    range: (from: string, to: string) => (from === to ? from : `${from}–${to}`),
    quiet: (n: number) => `${count(n, "run", "runs")}, nothing new`,
    stretch: (n: number) => `${count(n, "run", "runs")}, no problems`,
  },
  import: {
    // The page with every scheduled job: the imports, each body's members,
    // ControlAI's letter and statement from the web, Luma and CiviCRM, and
    // the rest, such as reading Gmail, sending mailings and tidying the logs.
    pageTitle: "Scheduled jobs",
    // Under the title.
    pageIntro: "Imports, sending and tidying that run on their own",
    // On a job's page, and its card, before it has ever run.
    never: "It hasn't run yet.",
    // At the foot of each job's card: how long till it next runs on its own (staffVocabulary.dueIn), and the time.
    runsAgain: (inWords: string, at: string) => `Runs again ${inWords} · ${at}`,
    // In place of that, and in amber as how its page says it stands, for a job whose key to an outside service isn't
    // set yet, so it doesn't run on its own; then when its page says it runs next.
    waitingForKey: "Waiting for its key",
    nextRunWithKey: "When its key is set",
    // On a job's page, the facts in its band: how it stands now; when it last ran; when it
    // runs again, how long till then (staffVocabulary.dueIn) and the time; and how often (frequent, nightly and so on).
    facts: {
      now: "Now",
      lastRun: "Last run",
      nextRun: "Next run",
      runs: "Runs",
    },
    nextRunAt: (inWords: string, at: string) => `${inWords} · ${at}`,
    // Each job's icon, named for screen readers and on hover: where it reads
    // from or works on. Then how often it runs, the overview's headings and
    // after its next run on the job's page.
    parliament: "UK Parliament",
    "scottish-parliament": "Scottish Parliament",
    senedd: "Welsh Parliament",
    "ni-assembly": "Northern Ireland Assembly",
    controlai: "ControlAI",
    database: "Database",
    sending: "Gmail, Postmark and WhatsApp",
    news: "Google News",
    geonames: "GeoNames",
    luma: "Luma",
    postmark: "Postmark",
    whatsapp: "WhatsApp",
    civicrm: "CiviCRM",
    gmail: "Gmail",
    nightly: "Nightly",
    // On a job's page, while a run of it is going: one a staff member started, or one of its schedule's.
    running: (who: string, when: string) => `Running, started by ${who} at ${when}. Can only run one at a time.`,
    runningScheduled: (when: string) => `Running now, started at ${when}. Can only run one at a time.`,
    frequent: "Every 5 minutes",
    "quarter-hour": "Every 15 minutes",
    hourly: "Hourly",
    monthly: "Monthly",
  },
};
