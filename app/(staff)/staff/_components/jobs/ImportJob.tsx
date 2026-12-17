import { hasPart, hasPlace, lumaCalendarOf, postalCodeNameOf, type Organisation } from "@/lib/organisations";
import { Fragment, type ReactNode } from "react";
import { askHref, CONTROLAI_LETTER_ASK, CONTROLAI_STATEMENT_ASK, EDM_ASK } from "@/lib/asks/asks";
import { EDM_PAGE } from "@/lib/asks/edm";
import { CIVICRM_HOME } from "@/lib/supporters/civicrm-links";
import { pressCopy } from "@/lib/press/copy";
import { CONTROLAI_LETTER_PAGE } from "@/lib/server/outside-services/controlai-letter";
import type { RunningJob } from "@/lib/server/import-run-lists.server";
import type { StaffPartId } from "@/lib/staff-sections";
import {
  IMPORT_JOBS,
  jobSchedule,
  jobsOf,
  type ImportJob,
  importPath,
  nextRun,
  type PoliticianImportJob,
  NIGHTLY,
  runStatus,
  runTone,
  SCHEDULES,
} from "@/lib/import-runs";
import type { AnyImportRun } from "@/lib/import-run-types";
import { CONTROLAI_STATEMENT_PAGE } from "@/lib/server/outside-services/controlai-statement";
import { ERRORS_LIST } from "@/lib/oversight/list-search";
import { dueIn, staffClock, staffTime } from "@/lib/staff-time";
import styles from "./ImportJob.module.css";
import ImportCard, { ImportCards } from "./ImportCard";
import ImportIcon, { type ImportSource } from "./ImportIcon";
import JobActions, { type RunJob } from "./JobActions";
import Run, { type Decide } from "./Run";
import { RunState } from "./RunBox";
import boxes from "./RunBox.module.css";
import RunList from "./RunList";
import RunningNow from "./RunningNow";
import ExternalLink from "../ui/ExternalLink";
import StaffLink from "../ui/StaffLink";
import Band, { BandFact } from "../ui/Band";
import { politiciansCopy } from "../politicians/copy";
import { jobsCopy } from "./copy";
import { jobTitle } from "@/lib/import-runs-copy";
import { StaffSentence } from "../ui/StaffMember";

// Every import and check: the overview at /staff/admin/scheduled-jobs, a card each,
// and each job's own page, with its button and every run it has made.

const words = jobsCopy.import;

/** GeoNames, whose postal codes are free to use with credit, which this link gives. */
const GEONAMES = "https://www.geonames.org/";

/** Where each job reads from, as its icon. */
const SOURCES: Record<ImportJob, ImportSource> = {
  "import-luma": "luma",
  "import-parliament": "parliament",
  "import-scottish-parliament": "scottish-parliament",
  "import-senedd": "senedd",
  "import-ni-assembly": "ni-assembly",
  "import-controlai": "controlai",
  "import-controlai-statement": "controlai",
  "import-edm": "parliament",
  "import-press": "news",
  "import-civicrm": "civicrm",
  "read-gmail": "gmail",
  "send-mailings": "sending",
  "tidy-logs": "database",
  "import-postal-codes": "geonames",
};

/** Where each body documents the API its import reads. */
const API_DOCS: Record<PoliticianImportJob, string> = {
  "import-parliament": "https://data.parliament.uk/membersdataplatform/memberquery.aspx",
  "import-scottish-parliament": "https://data.parliament.scot/#/api-list/",
  "import-senedd": "https://business.senedd.wales/mgWebService.asmx",
  "import-ni-assembly": "https://data.niassembly.gov.uk/members.asmx",
};

/** Where a link in a job's description leads: a part of the staff pages, Your account, or out of the site. */
type LinkPlace = StaffPartId | "me" | "outside";

/**
 * One link of a job's description: its words, where it goes and the place
 * that is, and the words that follow it. One to a part shows as a link only
 * where the organisation has the part.
 */
type Linked = { link: string; href: string; place: LinkPlace; after: string };

/**
 * A job's description and its button: the words it starts with, its links,
 * each with the words after it, and for some a sentence more. A description
 * that's a list of things (`list`) leaves out those at a place the
 * organisation hasn't, and joins the rest with its commas and its "and",
 * then its end.
 */
type About = {
  before: string;
  links: readonly Linked[];
  also: string | null;
  list: { comma: string; and: string; end: string } | null;
  button: string;
};

/** A description's first link, from its words, and the words before it. */
const opening = (intro: { before: string; link: string; after: string }, href: string, place: LinkPlace) => ({
  before: intro.before,
  first: { link: intro.link, after: intro.after, href, place },
});

/** A body's import's description and button, with its API's documentation linked. */
function politicianImport(job: PoliticianImportJob): About {
  const words = politiciansCopy.politicianImports;
  const { before, first } = opening(words.intros[job], API_DOCS[job], "outside");
  return { before, links: [first], also: words.held, list: null, button: words.importNow[job] };
}

/**
 * Each job's, but the import of postal codes', whose words name them as the
 * organisation's country does, Luma's, which reads the organisation's own
 * calendar, and reading Gmail, which reads for letters to politicians only
 * where the organisation sends them (about()).
 */
const ABOUT: Record<Exclude<ImportJob, "import-postal-codes" | "import-luma" | "read-gmail">, About> = {
  "import-parliament": politicianImport("import-parliament"),
  "import-scottish-parliament": politicianImport("import-scottish-parliament"),
  "import-senedd": politicianImport("import-senedd"),
  "import-ni-assembly": politicianImport("import-ni-assembly"),
  "import-controlai": {
    before: jobsCopy.controlAi.intro.before,
    links: [
      opening(jobsCopy.controlAi.intro, CONTROLAI_LETTER_PAGE, "outside").first,
      { ...jobsCopy.controlAi.introThen, href: askHref(CONTROLAI_LETTER_ASK), place: "politicians/asks" },
    ],
    also: null,
    list: null,
    button: jobsCopy.controlAi.importNow,
  },
  "import-controlai-statement": {
    before: jobsCopy.controlAiStatement.intro.before,
    links: [
      opening(jobsCopy.controlAiStatement.intro, CONTROLAI_STATEMENT_PAGE, "outside").first,
      { ...jobsCopy.controlAiStatement.introThen, href: askHref(CONTROLAI_STATEMENT_ASK), place: "politicians/asks" },
    ],
    also: null,
    list: null,
    button: jobsCopy.controlAiStatement.importNow,
  },
  "import-edm": {
    before: jobsCopy.edm.intro.before,
    links: [
      opening(jobsCopy.edm.intro, EDM_PAGE, "outside").first,
      { ...jobsCopy.edm.introThen, href: askHref(EDM_ASK), place: "politicians/asks" },
    ],
    also: null,
    list: null,
    button: jobsCopy.edm.importNow,
  },
  "import-press": {
    before: pressCopy.job.intro.before,
    links: [opening(pressCopy.job.intro, "/staff/outreach/press", "outreach/press").first],
    also: null,
    list: null,
    button: pressCopy.job.importNow,
  },
  "import-civicrm": {
    before: jobsCopy.civicrm.intro.before,
    links: [opening(jobsCopy.civicrm.intro, CIVICRM_HOME, "outside").first],
    also: null,
    list: null,
    button: jobsCopy.civicrm.importNow,
  },
  "send-mailings": {
    before: jobsCopy.sending.intro.before,
    links: [
      opening(jobsCopy.sending.intro, "/staff/supporters/campaigns", "supporters/campaigns").first,
      { ...jobsCopy.sending.introThen, href: "/staff/politicians/mailings", place: "politicians/mailings" },
      { ...jobsCopy.sending.introLast, href: "/staff/supporters/broadcasts", place: "supporters/broadcasts" },
    ],
    also: null,
    list: jobsCopy.sending.list,
    button: jobsCopy.sending.sendNow,
  },
  "tidy-logs": {
    before: jobsCopy.tidying.intro.before,
    links: [
      opening(jobsCopy.tidying.intro, "/staff/admin/audit-log", "admin/audit-log").first,
      { ...jobsCopy.tidying.introLast, href: ERRORS_LIST.path, place: "admin/errors" },
    ],
    also: null,
    list: jobsCopy.tidying.list,
    button: jobsCopy.tidying.tidyNow,
  },
};

/** What a job does at `organisation`, and its button. */
export function about(job: ImportJob, organisation: Organisation): About {
  const postalCodes = jobsCopy.postalCodes(postalCodeNameOf(organisation));
  const luma = opening(jobsCopy.luma.intro, lumaCalendarOf(organisation), "outside");
  const gmail = jobsCopy.gmailReading;
  // Its letters to politicians, whose replies it reads, as it does their threads and the letters inbox.
  const gmailIntro = hasPart(organisation, "politicians/mailings") ? gmail.intro : gmail.introBroadcasts;
  const all: Record<ImportJob, About> = {
    ...ABOUT,
    "import-postal-codes": {
      before: postalCodes.intro.before,
      links: [opening(postalCodes.intro, GEONAMES, "outside").first],
      also: null,
      list: null,
      button: postalCodes.importNow,
    },
    "import-luma": {
      before: luma.before,
      links: [
        {
          ...luma.first,
          after: luma.first.after + (hasPart(organisation, "outreach/events") ? jobsCopy.luma.tags : ""),
        },
      ],
      also: null,
      list: null,
      button: jobsCopy.luma.importNow,
    },
    "read-gmail": {
      before: gmailIntro.before,
      links: [opening(gmailIntro, "/staff/me", "me").first],
      also: null,
      list: null,
      button: gmail.readNow,
    },
  };
  return all[job];
}

/** Whether a link to `place` leads anywhere at `organisation`: out of the site, or to a staff page it has. */
const leadsAt = (organisation: Organisation, place: LinkPlace) => place === "outside" || hasPlace(organisation, place);

/**
 * A link in a job's description, to the place its job declares: out of the
 * site in a new tab; or to a staff page in this one, where the organisation
 * has that place, and otherwise its words alone, as a link there would
 * lead to a page it hasn't.
 */
function IntroLink({
  href,
  place,
  organisation,
  children,
}: {
  href: string;
  place: LinkPlace;
  organisation: Organisation;
  children: string;
}) {
  if (!leadsAt(organisation, place)) return children;
  return place === "outside" ? (
    <ExternalLink href={href}>{children}</ExternalLink>
  ) : (
    <StaffLink href={href}>{children}</StaffLink>
  );
}

/**
 * What the job does, with each place it reads from or works on linked; for
 * a list, the things at places the organisation has, joined.
 */
function Intro({ job, organisation }: { job: ImportJob; organisation: Organisation }) {
  const { before, links, also, list } = about(job, organisation);
  const parts = list ? links.filter((part) => leadsAt(organisation, part.place)) : links;
  /** The words after the `i`th's own: in a list, what joins it to the next, or the list's end. */
  const joined = (i: number) =>
    !list ? "" : i === parts.length - 1 ? list.end : i === parts.length - 2 ? list.and : list.comma;
  return (
    <>
      {before}
      {parts.map((part, i) => (
        <Fragment key={part.href}>
          <IntroLink href={part.href} place={part.place} organisation={organisation}>
            {part.link}
          </IntroLink>
          {part.after}
          {joined(i)}
        </Fragment>
      ))}
      {also && ` ${also}`}
    </>
  );
}

/** That a run of the job is going, and since when; or its newest run on a line (RunBox); or that it has never run. */
function NewestRun({
  run,
  running,
  organisation,
}: {
  run: AnyImportRun | undefined;
  running?: RunningJob;
  organisation: Organisation;
}) {
  if (running)
    return (
      <p className={boxes.line}>
        <RunState tone="blue">{jobsCopy.runs.status.running}</RunState>
        <span className={boxes.when}>{staffTime(running.startedAt, organisation)}</span>
      </p>
    );
  if (!run) return <p className={styles.never}>{words.never}</p>;
  return <Run organisation={organisation} run={run} variant="line" />;
}

/** How the job stands, as its page's first fact: running, or how its newest run ended; nothing before its first. */
function jobState(run: AnyImportRun | undefined, running: RunningJob | undefined): ReactNode {
  if (running) return <RunState tone="blue">{jobsCopy.runs.status.running}</RunState>;
  return run && <RunState tone={runTone(run)}>{jobsCopy.runs.status[runStatus(run)]}</RunState>;
}

/** When a job next runs after `now`, as the overview's cards end: "Runs again in 4 minutes · 11:15". */
function untilNext(job: ImportJob, now: Date, organisation: Organisation): string {
  const next = nextRun(job, now);
  return words.runsAgain(dueIn(next, now), staffClock(next, organisation));
}

/**
 * Every job that runs for the organisation (jobsOf()), a card each, under a
 * heading for how often it runs: every 5 minutes, every 15, hourly,
 * nightly, then monthly; under the page's head.
 */
export function ImportOverview({
  newest,
  running,
  waiting,
  now,
  organisation,
}: {
  /** Each job's newest run, in IMPORT_JOBS order; undefined for one that has never run. */
  newest: (AnyImportRun | undefined)[];
  /** Each job's run going now, in the same order. */
  running: (RunningJob | undefined)[];
  /** The jobs waiting for a key, which don't run on their own till it's set: their cards say so for when. */
  waiting: readonly ImportJob[];
  /** The time the page shows, which each job's next run is after. */
  now: Date;
  organisation: Organisation;
}) {
  const jobs = jobsOf(organisation);
  return (
    <>
      {SCHEDULES.filter((schedule) => jobs.some((job) => jobSchedule(job) === schedule)).map((schedule) => (
        <Fragment key={schedule}>
          <h2>{words[schedule]}</h2>
          <ImportCards>
            {IMPORT_JOBS.map((job, i) =>
              jobSchedule(job) === schedule && jobs.includes(job) ? (
                <ImportCard
                  key={job}
                  title={jobTitle(job, organisation)}
                  href={importPath(job)}
                  icon={<ImportIcon source={SOURCES[job]} />}
                  next={waiting.includes(job) ? words.waitingForKey : untilNext(job, now, organisation)}
                >
                  <NewestRun organisation={organisation} run={newest[i]} running={running[i]} />
                </ImportCard>
              ) : null,
            )}
          </ImportCards>
        </Fragment>
      ))}
    </>
  );
}

/**
 * One job's page: its icon and name, what it does under them, and its
 * button; then in a line, how it stands, when it last ran, when it runs
 * again and how often; and every run it has made, a row each, newest first.
 */
export function ImportJobPage({
  job,
  runs,
  running,
  waiting,
  run,
  decide,
  now,
  organisation,
}: {
  job: ImportJob;
  runs: AnyImportRun[];
  /** Its run going now, which a press won't add to. */
  running?: RunningJob;
  /** Whether it waits for a key, so it doesn't run on its own: how it stands, and its next run, say so. */
  waiting: boolean;
  /** The Server Action that runs the job now. */
  run: RunJob;
  /** Applies or discards a held import. */
  decide: Decide;
  /** The time the page shows, which its next run is after. */
  now: Date;
  organisation: Organisation;
}): ReactNode {
  const next = nextRun(job, now);
  return (
    <>
      <Band
        lead={<ImportIcon source={SOURCES[job]} large />}
        title={jobTitle(job, organisation)}
        subtitle={<Intro job={job} organisation={organisation} />}
        aside={<JobActions action={run} label={about(job, organisation).button} disabled={Boolean(running)} />}
      >
        {/* One never run has neither: the list under it says so. */}
        <BandFact label={words.facts.now}>
          {waiting && !running ? <RunState tone="amber">{words.waitingForKey}</RunState> : jobState(runs[0], running)}
        </BandFact>
        <BandFact label={words.facts.lastRun}>{runs[0] && staffTime(runs[0].at, organisation)}</BandFact>
        <BandFact label={words.facts.nextRun}>
          {waiting ? words.nextRunWithKey : words.nextRunAt(dueIn(next, now), staffClock(next, organisation))}
        </BandFact>
        <BandFact label={words.facts.runs}>{words[jobSchedule(job)]}</BandFact>
      </Band>
      {running && (
        <RunningNow>
          {running.startedBy === NIGHTLY ? (
            words.runningScheduled(staffTime(running.startedAt, organisation))
          ) : (
            <StaffSentence
              words={(who) => words.running(who, staffTime(running.startedAt, organisation))}
              email={running.startedBy}
            />
          )}
        </RunningNow>
      )}
      <RunList organisation={organisation} runs={runs} none={words.never} decide={decide} running={running} />
    </>
  );
}
