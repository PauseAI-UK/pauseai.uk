// The import log's jobs, shared by the server (lib/server/import-runs.server.ts)
// and the staff components that show a run (app/(staff)/staff/_components/jobs/Run.tsx):
// each job's declaration, and how a run's ending reads. The runs' types are
// in ./import-run-types.ts.
import { nextCronRun } from "./cron";
import {
  hasParliament,
  hasPart,
  hasStaffPages,
  loadsPostalCodes,
  ORGANISATIONS,
  type Organisation,
} from "./organisations";
import type { Body } from "./politician-houses";
import type { AnyImportRun, ImportRunStatus, JobResults } from "./import-run-types";
import type { KeyService } from "./keys/keys";
import { problemTone } from "./problems";
import type { StaffPlace } from "./staff-sections";

/**
 * How often a job runs on its own: every 5 minutes, every 15, hourly,
 * nightly or monthly, each by a scheduled function in
 * netlify/functions/<job>/ whose cron says the same
 * (netlify/scheduled.test.ts).
 */
export type JobSchedule = "frequent" | "quarter-hour" | "hourly" | "nightly" | "monthly";

/** The schedules, the most often first: the order of the overview's sections. */
export const SCHEDULES = [
  "frequent",
  "quarter-hour",
  "hourly",
  "nightly",
  "monthly",
] as const satisfies readonly JobSchedule[];

/** The longest each schedule goes from one run to the next, in minutes: a monthly one's is the longest month. */
const MINUTES_APART: Record<JobSchedule, number> = {
  frequent: 5,
  "quarter-hour": 15,
  hourly: 60,
  nightly: 24 * 60,
  monthly: 31 * 24 * 60,
};

/** What a call to /api/cron/import-press did, and how many finds are left unread; nothing, when another run was going. */
export type PressCall = { searched?: number; read?: number; known?: number; unreadable?: number; left?: number };

/**
 * Whether calling the press survey again would read more: finds are left
 * unread, and this call got through some, or searched, so Google and the
 * news sites are answering. A call that did neither was turned away, and
 * the rest wait for the next night.
 */
export function moreToRead({ searched = 0, read = 0, known = 0, unreadable = 0, left = 0 }: PressCall): boolean {
  return left > 0 && searched + read + known + unreadable > 0;
}

type Counts = { sent?: number; skipped?: number; failed?: number; left?: number };

/** What a call to /api/cron/send-mailings did, and how many letters and broadcasts' copies are left; nothing, when another run was going. */
export type SendingCall = Counts & { broadcasts?: Counts };

const done = ({ sent = 0, skipped = 0, failed = 0 }: Counts) => sent + skipped + failed;

/**
 * Whether calling the sending again would send more: letters or copies of
 * broadcasts are left, and this call got through some, so not every account
 * sending them is at its limit, nor every broadcast waiting for CiviCRM.
 */
export function moreToSend({ broadcasts = {}, ...letters }: SendingCall): boolean {
  const left = (letters.left ?? 0) + (broadcasts.left ?? 0);
  return left > 0 && done(letters) + done(broadcasts) > 0;
}

/** Where a link in a job's description leads: a part of the staff pages, a staff page outside the tree, or out of the site. */
export type LinkPlace = StaffPlace | "outside";

/**
 * What a job declares of itself, `Result` being its account of a run
 * (JobResults). Every field is required, so a job with nothing to say of
 * one says so, with null, false or an empty list.
 */
type JobDeclaration<Result> = {
  /** Its page, /staff/admin/scheduled-jobs/<slug>. */
  slug: string;
  schedule: JobSchedule;
  /**
   * When it runs, the same as its scheduled function's, which Netlify reads
   * without running the code, so it's written out there too
   * (netlify/scheduled.test.ts checks they agree).
   */
  cron: string;
  /**
   * For a job with more to do than a run can: how long a run works, in
   * milliseconds, before it stops taking on more, leaving the rest for the
   * next. Every run is a request to the site, which a Netlify function
   * stops at 30 seconds, so a budget leaves room for the run's last steps.
   * Null for a job whose run does all its work.
   */
  budgetMs: number | null;
  /**
   * Whether the background function that runs every job
   * (netlify/functions/run-job-background) calls the job again at once, by
   * what the call before answered, which has no counts when another run
   * was going. Null for a job whose one call is its whole run.
   */
  carriesOn: ((said: Partial<Result>) => boolean) | null;
  /**
   * Whether a run that went wrong only in ways that pass by themselves, such
   * as a service that didn't answer in time, is followed a little later by
   * another, by the background function that runs every job, before staff
   * are emailed (docs/operations.md, "When a service fails for a while").
   * False for a job whose next run picks up what this one missed, and whose
   * run is too long or costly to repeat.
   */
  triesAgain: boolean;
  /**
   * Whether a run that ended left work for a later one, so its line says
   * "Incomplete" in place of done or unchanged. Null for a job whose runs
   * never say so.
   */
  leftWork: ((result: Result) => boolean) | null;
  /**
   * For a job that runs many times a day: whether a run that went well and
   * left no work is routine, so further down its page it's folded with
   * others like it (lib/jobs/run-log.ts). Null for a job whose every such
   * run has a row of its own.
   */
  routine: ((result: Result) => boolean) | null;
  /**
   * Whether it runs for an organisation, by what the organisation has: a
   * part of the staff pages, its country's sources, or a line of its entry.
   * No job names an organisation.
   */
  runsFor: (organisation: Organisation) => boolean;
  /**
   * The organisation's own keys to outside services it needs (lib/keys/keys.ts),
   * which its Keys page then asks for: those its `runs` read, which it waits
   * for (lib/jobs/job-keys.server.ts), and those only the service's
   * `webhooks` calling the site read, which don't hold its runs up.
   */
  keys: { runs: readonly KeyService[]; webhooks: readonly KeyService[] };
  /**
   * Whether a run of it can sweep the notifications: end those no longer
   * true and send again the emails that failed (sweeperOf(), below). The
   * job that says so hands the sweep to asRun()
   * (lib/server/import-runs.server.ts), which the types hold it to.
   */
  sweeps: boolean;
  /**
   * Where each link in its description leads, in the description's order
   * (ImportJob.tsx has the words and the addresses). One to a part shows
   * as a link only where the organisation has the part.
   */
  links: readonly LinkPlace[];
};

/** Whether an organisation sends email of the kinds the sending sends and reading Gmail reads the replies to. */
const sendsEmail = (organisation: Organisation) =>
  (["politicians/mailings", "supporters/broadcasts", "supporters/campaigns"] as const).some((part) =>
    hasPart(organisation, part),
  );

/** Whether an organisation keeps politicians, and `body` is one of its country's parliaments, whose members it imports. */
const keepsMembersOf = (body: Body) => (organisation: Organisation) =>
  hasPart(organisation, "politicians/people") && hasParliament(organisation, body);

/** Whether an organisation has asks, and its country's is the parliament whose campaigns ControlAI's and the EDM's are. */
const asksAtParliament = (organisation: Organisation) =>
  hasPart(organisation, "politicians/asks") && hasParliament(organisation, "parliament");

/**
 * Every job, by its name in the import log (`import_runs.job`), with its
 * declaration: all a job is but its result's type (JobResults in
 * ./import-run-types.ts, which has the same names), what runs it
 * (lib/jobs/jobs.server.ts), its route and its scheduled function, how a
 * run of it shows (Run.tsx), and its words (importRunsCopy.jobTitles in
 * lib/import-runs-copy.ts, ImportJob.tsx). The overview lists them in this
 * order.
 */
export const JOBS = {
  "import-luma": {
    slug: "luma",
    schedule: "frequent",
    cron: "2-59/5 * * * *",
    budgetMs: 20_000,
    carriesOn: null,
    triesAgain: true,
    // Cut short by its time, by Luma's rate limit, or by another run.
    leftWork: (result) => result.stoppedBy !== undefined,
    routine: () => true,
    runsFor: (organisation) => organisation.lumaCalendar !== null,
    keys: { runs: ["luma"], webhooks: ["luma-webhook"] },
    sweeps: false,
    links: ["outside"],
  },
  "import-civicrm": {
    slug: "civicrm",
    schedule: "hourly",
    cron: "49 * * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: (organisation) => organisation.globalChapter,
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside"],
  },
  "read-gmail": {
    slug: "gmail",
    schedule: "frequent",
    cron: "*/5 * * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    // One that searched a mailbox again, as Gmail had forgotten its place, has a row of its own.
    routine: (result) => !result.accounts.some((account) => account.restarted),
    runsFor: sendsEmail,
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["me"],
  },
  "send-mailings": {
    slug: "sending",
    schedule: "quarter-hour",
    cron: "3,18,33,48 * * * *",
    budgetMs: 8_000,
    carriesOn: moreToSend,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: sendsEmail,
    keys: { runs: [], webhooks: [] },
    sweeps: true,
    links: ["supporters/campaigns", "politicians/mailings", "supporters/broadcasts"],
  },
  "import-parliament": {
    slug: "parliament",
    schedule: "nightly",
    cron: "21 6 * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: keepsMembersOf("parliament"),
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside"],
  },
  "import-scottish-parliament": {
    slug: "scottish-parliament",
    schedule: "nightly",
    cron: "22 6 * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: keepsMembersOf("scottish-parliament"),
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside"],
  },
  "import-senedd": {
    slug: "senedd",
    schedule: "nightly",
    cron: "23 6 * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: keepsMembersOf("senedd"),
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside"],
  },
  "import-ni-assembly": {
    slug: "ni-assembly",
    schedule: "nightly",
    cron: "24 6 * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: keepsMembersOf("ni-assembly"),
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside"],
  },
  "import-controlai": {
    slug: "controlai",
    schedule: "nightly",
    cron: "25 6 * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: asksAtParliament,
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside", "politicians/asks"],
  },
  "import-controlai-statement": {
    slug: "controlai-statement",
    schedule: "nightly",
    cron: "26 6 * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: asksAtParliament,
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside", "politicians/asks"],
  },
  "import-edm": {
    slug: "edm",
    schedule: "nightly",
    cron: "28 6 * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: asksAtParliament,
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside", "politicians/asks"],
  },
  "import-press": {
    slug: "press",
    schedule: "nightly",
    cron: "29 6 * * *",
    budgetMs: 22_000,
    carriesOn: moreToRead,
    // Long, and asks Claude of each find: a find it couldn't read is tried again the next night.
    triesAgain: false,
    leftWork: null,
    routine: null,
    runsFor: (organisation) => hasPart(organisation, "outreach/press"),
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outreach/press"],
  },
  "tidy-logs": {
    slug: "tidying",
    schedule: "nightly",
    cron: "27 6 * * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: hasStaffPages,
    keys: { runs: [], webhooks: [] },
    // So an organisation that doesn't run the sending has a job that sweeps.
    sweeps: true,
    links: ["admin/audit-log", "admin/errors"],
  },
  "import-postal-codes": {
    slug: "postal-codes",
    schedule: "monthly",
    cron: "30 6 1 * *",
    budgetMs: null,
    carriesOn: null,
    triesAgain: true,
    leftWork: null,
    routine: null,
    runsFor: loadsPostalCodes,
    keys: { runs: [], webhooks: [] },
    sweeps: false,
    links: ["outside"],
  },
} as const satisfies { [Job in keyof JobResults]: JobDeclaration<JobResults[Job]> };

export type ImportJob = keyof typeof JOBS;
export const IMPORT_JOBS = Object.keys(JOBS) as ImportJob[];

export function isImportJob(value: string): value is ImportJob {
  return Object.hasOwn(JOBS, value);
}

/** A job's declaration, as one whose result is that job's, for code handed a job and its result together. */
function declared<Job extends ImportJob>(job: Job): JobDeclaration<JobResults[Job]> {
  const all: { readonly [One in ImportJob]: JobDeclaration<JobResults[One]> } = JOBS;
  return all[job];
}

/** How often a job runs on its own. */
export function jobSchedule(job: ImportJob): JobSchedule {
  return JOBS[job].schedule;
}

/**
 * The longest a job goes between `times` of its scheduled runs in a row, in
 * minutes: how far back the first of them can be when the last has just
 * run.
 */
export function minutesAcross(job: ImportJob, times: number): number {
  return MINUTES_APART[jobSchedule(job)] * times;
}

/** The organisation's own keys a job needs. */
export function keysOf(job: ImportJob): readonly KeyService[] {
  const { runs, webhooks } = declared(job).keys;
  return [...runs, ...webhooks];
}

/** The keys `job`'s runs read, which it waits for before its schedule runs it. */
export function runKeysOf(job: ImportJob): readonly KeyService[] {
  return declared(job).keys.runs;
}

/** Where each link in a job's description leads, in order. */
export function linksOf(job: ImportJob): readonly LinkPlace[] {
  return JOBS[job].links;
}

/**
 * Whether `job` has more to do at once, after a call to its route that
 * answered `said`: what the background function that runs every job asks.
 */
export function carriesOn<Job extends ImportJob>(job: Job, said: Partial<JobResults[Job]>): boolean {
  const more = declared(job).carriesOn;
  return more !== null && more(said);
}

/** Whether a run of `job` that went wrong only in ways that pass by themselves is followed by another. */
export function triesAgain(job: ImportJob): boolean {
  return JOBS[job].triesAgain;
}

/**
 * What a job's route answers for a run kept as tried again
 * (lib/jobs/job-route.server.ts), which the background function that runs
 * every job runs again, after a wait (AGAIN_AFTER_MS).
 */
export const TRY_AGAIN = { tryAgain: true } as const;

/** Whether a job's route answered TRY_AGAIN. */
export function askedToTryAgain(said: object): boolean {
  return "tryAgain" in said && said.tryAgain === true;
}

/**
 * How long the background function waits before each try again of a run
 * that went wrong only in ways that pass by themselves, in milliseconds:
 * past a service down for a moment, and well within its 12 minutes.
 */
export const AGAIN_AFTER_MS = [30_000, 60_000, 120_000, 240_000];

/** When a job next runs on its own, after `now`. */
export function nextRun(job: ImportJob, now: Date): Date {
  return nextCronRun(JOBS[job].cron, now);
}

/** Where a job's page is. */
export function importPath(job: ImportJob): string {
  return `/staff/admin/scheduled-jobs/${JOBS[job].slug}`;
}

/** The job a page's slug names, if any. */
export function jobBySlug(slug: string): ImportJob | undefined {
  return IMPORT_JOBS.find((job) => JOBS[job].slug === slug);
}

/** A job's newest run as a list for RunList: itself, or none if it has never run. */
export function asList<Run>(run: Run | undefined): Run[] {
  return run ? [run] : [];
}

/** Who starts the scheduled runs (netlify/functions/), whatever their schedule. Staff runs are started by the staff member's email. */
export const NIGHTLY = "nightly";

/** Who discarded a held run that a newer run of its job replaced, as only the newest list can be applied. */
export const NEWER_RUN = "newer run";

/** The imports of each body's members (lib/politicians/imports.server.ts), the only runs held for a decision. */
export const POLITICIAN_IMPORT_JOBS = [
  "import-parliament",
  "import-scottish-parliament",
  "import-senedd",
  "import-ni-assembly",
] as const satisfies readonly ImportJob[];
export type PoliticianImportJob = (typeof POLITICIAN_IMPORT_JOBS)[number];

/** Whether a run of `job` that ended with `result` left work for a later one. */
function leftWork<Job extends ImportJob>(job: Job, result: JobResults[Job]): boolean {
  const left = declared(job).leftWork;
  return left !== null && left(result);
}

/** Whether a run of `job` that went well with `result`, and left no work, is routine. */
export function isRoutine<Job extends ImportJob>(job: Job, result: JobResults[Job]): boolean {
  const routine = declared(job).routine;
  return routine !== null && routine(result);
}

/** How a run ended, as its line says it: its status, or one of the three endings worked out from what it kept. */
export type RunEnding = ImportRunStatus | "notWorking" | "problems" | "incomplete";

/**
 * How a run ended, as its line in the import log says it: failed; else not
 * working, if it recorded a red problem (ProblemTone); else with problems,
 * if it recorded amber ones; else incomplete, if it left work for a later
 * run; else its status.
 */
export function runStatus(run: AnyImportRun): RunEnding {
  if (run.status === "failed") return "failed";
  if (run.problems.some((p) => problemTone(p) === "red")) return "notWorking";
  if (run.problems.length > 0) return "problems";
  if (leftWork(run.job, run.result)) return "incomplete";
  return run.status;
}

/**
 * How a run ended, as a colour, one for each ending: green when it went
 * well, changing something or nothing; amber held, with more to do, or with
 * problems; red failed or not working; none when it was discarded, or never
 * ran.
 */
export function runTone(run: AnyImportRun | undefined): "green" | "amber" | "red" | undefined {
  if (!run) return undefined;
  const status = runStatus(run);
  if (status === "failed" || status === "notWorking") return "red";
  if (status === "held" || status === "incomplete" || status === "problems") return "amber";
  return run.status === "discarded" ? undefined : "green";
}

/** The organisations a job runs for, of `among`: those it says it runs for (`runsFor`). */
export function organisationsRunning(job: ImportJob, among: readonly Organisation[] = ORGANISATIONS): Organisation[] {
  return among.filter((organisation) => declared(job).runsFor(organisation));
}

/** The jobs that run for `organisation`, in IMPORT_JOBS order. */
export function jobsOf(organisation: Organisation): ImportJob[] {
  return IMPORT_JOBS.filter((job) => organisationsRunning(job, [organisation]).length > 0);
}

/**
 * Whether an organisation's people's answers include PauseAI Global's: it
 * runs the CiviCRM import, which reads them from Global's CiviCRM, which
 * only Global can change and which a stop is told of; and its people hear
 * from Global too.
 */
export function withGlobal(organisation: Organisation): boolean {
  return jobsOf(organisation).includes("import-civicrm");
}

/** The job a page's slug names, if it's one that runs for `organisation`. */
export function jobAt(slug: string, organisation: Organisation): ImportJob | undefined {
  return jobsOf(organisation).find((job) => JOBS[job].slug === slug);
}

/**
 * The job whose runs sweep the notifications for `organisation`: of its
 * jobs that can (`sweeps`), the one that runs most often, so one job
 * sweeps for it, and two runs never send the same email. None for an
 * organisation with no such job.
 */
export function sweeperOf(organisation: Organisation): ImportJob | undefined {
  const able = jobsOf(organisation).filter((job) => JOBS[job].sweeps);
  return SCHEDULES.flatMap((schedule) => able.filter((job) => jobSchedule(job) === schedule)).at(0);
}
