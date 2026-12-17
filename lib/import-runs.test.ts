import { describe, expect, it } from "vitest";
import {
  asList,
  carriesOn,
  IMPORT_JOBS,
  importPath,
  isImportJob,
  jobAt,
  jobBySlug,
  jobsOf,
  jobSchedule,
  keysOf,
  runKeysOf,
  linksOf,
  minutesAcross,
  moreToRead,
  moreToSend,
  nextRun,
  organisationsRunning,
  runStatus,
  runTone,
  SCHEDULES,
  sweeperOf,
} from "./import-runs";
import { ORGANISATIONS, PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION, type Organisation } from "./organisations";
import { STAFF_PARTS } from "./staff-sections";
import {
  exampleFailedRun,
  exampleImportResult,
  exampleGmailResult,
  exampleHeldImport,
  exampleLumaResult,
  exampleRun,
} from "../app/(staff)/staff/_components/jobs/RunList.examples";

it("knows the jobs", () => {
  expect(isImportJob("import-parliament")).toBe(true);
  expect(isImportJob("sync-politicians")).toBe(false);
  expect(isImportJob("sync-mps")).toBe(false);
  expect(isImportJob("")).toBe(false);
  expect(isImportJob("sync-peers")).toBe(false);
  expect(isImportJob("toString")).toBe(false);
});

it("knows which jobs run on a schedule, and how often", () => {
  expect(jobSchedule("import-luma")).toBe("frequent");
  expect(jobSchedule("import-civicrm")).toBe("hourly");
  expect(jobSchedule("tidy-logs")).toBe("nightly");
  expect(jobSchedule("import-postal-codes")).toBe("monthly");
});

it("knows when a job next runs, by its cron", () => {
  const now = new Date("2026-11-16T10:20:00Z");
  expect(nextRun("send-mailings", now)).toEqual(new Date("2026-11-16T10:33:00Z"));
  expect(nextRun("import-parliament", now)).toEqual(new Date("2026-11-17T06:21:00Z"));
  expect(nextRun("import-postal-codes", now)).toEqual(new Date("2026-12-01T06:30:00Z"));
});

it("knows the longest a job goes between its scheduled runs, which no two of its times are further apart than", () => {
  expect(minutesAcross("import-luma", 3)).toBe(15);
  expect(minutesAcross("import-postal-codes", 3)).toBe(3 * 31 * 24 * 60);
  for (const job of IMPORT_JOBS) {
    // From the end of June, so a monthly job's times are across July and August, its longest months in a row.
    let at = nextRun(job, new Date("2026-06-30T12:00:00Z"));
    for (let times = 0; times < 4; times++) {
      const next = nextRun(job, at);
      expect((next.getTime() - at.getTime()) / 60_000, job).toBeLessThanOrEqual(minutesAcross(job, 1));
      at = next;
    }
  }
});

it("knows the keys each job needs, and where its description's links lead", () => {
  expect(keysOf("import-luma")).toEqual(["luma", "luma-webhook"]);
  expect(keysOf("tidy-logs")).toEqual([]);
  // Luma's runs read its key alone; its webhook's secret is for Luma calling the site.
  expect(runKeysOf("import-luma")).toEqual(["luma"]);
  expect(linksOf("tidy-logs")).toEqual(["admin/audit-log", "admin/errors"]);
  // Every link leads to a part of the staff pages, to Your account, or out of the site.
  const places: readonly string[] = [...STAFF_PARTS, "me", "outside"];
  for (const job of IMPORT_JOBS) expect(places, job).toEqual(expect.arrayContaining([...linksOf(job)]));
});

describe("moreToRead", () => {
  const CALL = { searched: 0, read: 0, known: 0, unreadable: 0, left: 0 };

  it("is while finds are left and the last call searched, or read, found known or failed to read some", () => {
    expect(moreToRead({ ...CALL, left: 2, read: 1 })).toBe(true);
    // A call whose time went on searching, as the night's first can, has read none yet, and Google has answered it.
    expect(moreToRead({ ...CALL, left: 26, searched: 3 })).toBe(true);
    expect(moreToRead({ ...CALL, left: 2, known: 1 })).toBe(true);
    expect(moreToRead({ ...CALL, left: 2, unreadable: 1 })).toBe(true);
    expect(moreToRead({ ...CALL, left: 2 })).toBe(false);
    expect(moreToRead({ ...CALL, read: 3 })).toBe(false);
  });

  it("isn't when another run was going, which answers without counts", () => {
    expect(moreToRead({})).toBe(false);
  });
});

describe("moreToSend", () => {
  const RUN = { sent: 0, skipped: 0, failed: 0, left: 0 };

  it("is while letters are left and the last call sent, skipped or failed some", () => {
    expect(moreToSend({ ...RUN, left: 2, sent: 1 })).toBe(true);
    expect(moreToSend({ ...RUN, left: 2, skipped: 1 })).toBe(true);
    expect(moreToSend({ ...RUN, left: 2, failed: 1 })).toBe(true);
    expect(moreToSend({ ...RUN, left: 2 })).toBe(false);
    expect(moreToSend({ ...RUN, sent: 3 })).toBe(false);
  });

  it("is while broadcasts' copies are left too, and the last call got through some of anything", () => {
    const broadcasts = { sent: 0, skipped: 0, failed: 0, left: 500 };
    expect(moreToSend({ ...RUN, broadcasts: { ...broadcasts, sent: 500 } })).toBe(true);
    expect(moreToSend({ ...RUN, broadcasts: { ...broadcasts, skipped: 1 } })).toBe(true);
    expect(moreToSend({ ...RUN, broadcasts: { ...broadcasts, failed: 1 } })).toBe(true);
    expect(moreToSend({ ...RUN, broadcasts })).toBe(false);
    expect(moreToSend({ ...RUN, sent: 1, broadcasts })).toBe(true);
  });

  it("isn't when another run was going, which answers without counts", () => {
    expect(moreToSend({})).toBe(false);
  });
});

it("has the press survey and the sending called again while they say there's more, and every other job done in a call", () => {
  expect(carriesOn("import-press", { read: 1, left: 1 })).toBe(true);
  expect(carriesOn("send-mailings", { sent: 1, left: 1 })).toBe(true);
  expect(carriesOn("send-mailings", { sent: 1, left: 0 })).toBe(false);
  expect(carriesOn("import-luma", { eventsLeft: 4, stoppedBy: "time" })).toBe(false);
});

describe("the job that sweeps the notifications", () => {
  it("is one of every organisation's that has any job, so none is left with an email that failed never sent again", () => {
    for (const organisation of ORGANISATIONS.filter((each) => jobsOf(each).length > 0)) {
      const sweeper = sweeperOf(organisation);
      expect(sweeper, organisation.name).toBeDefined();
      expect(jobsOf(organisation), organisation.name).toContain(sweeper);
    }
  });

  it("is the one of its jobs that can sweep that runs most often: the sending, and the tidying where that doesn't run", () => {
    expect(sweeperOf(PAUSEAI_UK_ORGANISATION)).toBe("send-mailings");
    expect(sweeperOf(ALLIANCE_ORGANISATION)).toBe("send-mailings");
    expect(sweeperOf({ ...ALLIANCE_ORGANISATION, parts: ["outreach/events"] })).toBe("tidy-logs");
    // At least nightly, for every organisation.
    for (const organisation of ORGANISATIONS.filter((each) => jobsOf(each).length > 0)) {
      const often = SCHEDULES.indexOf(jobSchedule(sweeperOf(organisation)!));
      expect(often, organisation.name).toBeLessThanOrEqual(SCHEDULES.indexOf("nightly"));
    }
    // The list of postal codes alone, with no staff pages to tidy.
    expect(sweeperOf({ ...ALLIANCE_ORGANISATION, parts: [] })).toBeUndefined();
  });
});

it("lists a job's newest run, or none", () => {
  expect(asList("run")).toEqual(["run"]);
  expect(asList(undefined)).toEqual([]);
});

it("gives each job a page of its own, and finds the job from its page's slug", () => {
  expect(importPath("import-parliament")).toBe("/staff/admin/scheduled-jobs/parliament");
  for (const job of IMPORT_JOBS) expect(jobBySlug(importPath(job).split("/").pop()!)).toBe(job);
  expect(jobBySlug("history")).toBeUndefined();
  // An organisation has the jobs that run for it, in the jobs' order, and only their pages: a chapter of PauseAI
  // Global with staff pages and no Luma calendar has CiviCRM's import and the tidying.
  const some: Organisation = { ...PAUSEAI_UK_ORGANISATION, parts: ["admin/scheduled-jobs"], lumaCalendar: null };
  expect(organisationsRunning("import-civicrm", [some, ALLIANCE_ORGANISATION])).toEqual([some]);
  expect(organisationsRunning("import-luma", [some, PAUSEAI_UK_ORGANISATION])).toEqual([PAUSEAI_UK_ORGANISATION]);
  expect(jobsOf(some)).toEqual(["import-civicrm", "tidy-logs"]);
  // PauseAI UK has every job but the list of postal codes, and Safe AI Alliance US the list, Luma, Gmail, the sending and
  // the tidying.
  expect(jobsOf(PAUSEAI_UK_ORGANISATION)).toEqual(IMPORT_JOBS.filter((job) => job !== "import-postal-codes"));
  expect(jobsOf(ALLIANCE_ORGANISATION)).toEqual([
    "import-luma",
    "read-gmail",
    "send-mailings",
    "tidy-logs",
    "import-postal-codes",
  ]);
  expect(jobAt("civicrm", some)).toBe("import-civicrm");
  expect(jobAt("luma", some)).toBeUndefined();
  expect(jobAt("history", some)).toBeUndefined();
});

it("runs each job by what the organisation has, never by which it is", () => {
  const at = (organisation: Partial<Organisation>) =>
    jobsOf({ ...ALLIANCE_ORGANISATION, lumaCalendar: null, ...organisation });
  // Politicians in the UK imports its four parliaments' members; in the US, which has none of them, nothing.
  expect(at({ country: "GB", parts: ["politicians/people"] })).toEqual([
    "import-parliament",
    "import-scottish-parliament",
    "import-senedd",
    "import-ni-assembly",
    "tidy-logs",
  ]);
  expect(at({ parts: ["politicians/people"] })).toEqual(["tidy-logs", "import-postal-codes"]);
  // Asks in the UK import ControlAI's and the EDM's campaigns, which are at its parliament.
  expect(at({ country: "GB", parts: ["politicians/asks"] })).toEqual([
    "import-controlai",
    "import-controlai-statement",
    "import-edm",
    "tidy-logs",
  ]);
  expect(at({ parts: ["politicians/asks"] })).toEqual(["tidy-logs", "import-postal-codes"]);
  // Any part that sends email sends it and reads its replies; Press surveys the press; a Luma calendar is imported.
  for (const part of ["politicians/mailings", "supporters/broadcasts", "supporters/campaigns"] as const) {
    expect(at({ country: "GB", parts: [part] }), part).toEqual(["read-gmail", "send-mailings", "tidy-logs"]);
  }
  expect(at({ country: "GB", parts: ["outreach/press"] })).toEqual(["import-press", "tidy-logs"]);
  expect(at({ country: "GB", parts: [], lumaCalendar: "https://luma.com/example" })).toEqual(["import-luma"]);
  // A chapter of PauseAI Global imports its contacts from CiviCRM, staff pages or none.
  expect(at({ country: "GB", parts: [], globalChapter: true })).toEqual(["import-civicrm"]);
  expect(at({ country: "GB", parts: [] })).toEqual([]);
});

it("has every job run for some organisation", () => {
  for (const job of IMPORT_JOBS) expect(organisationsRunning(job), job).not.toEqual([]);
});

it("says a run that left work for a later one is incomplete, in place of done or unchanged, but not failed", () => {
  expect(runStatus(exampleRun("import-luma", { ...exampleLumaResult, stoppedBy: "time" }))).toBe("incomplete");
  expect(runStatus(exampleRun("import-luma", { ...exampleLumaResult, stoppedBy: "running" }))).toBe("incomplete");
  expect(runStatus(exampleRun("import-luma", { ...exampleLumaResult, stoppedBy: "rate-limit" }))).toBe("incomplete");
  expect(runStatus(exampleRun("import-luma", exampleLumaResult))).toBe("ok");
  expect(runStatus(exampleFailedRun("import-luma", "boom", {}))).toBe("failed");
  expect(runStatus(exampleHeldImport)).toBe("held");
});

it("says a run that recorded a red problem isn't working, whatever else it did, unless it failed outright", () => {
  const amber = { code: "events.numbersUnread", what: "Badly formatted", tone: "amber" as const };
  const red = { code: "events.eventGuests", what: "Couldn't read the guests of an event", tone: "red" as const };
  expect(runStatus(exampleRun("import-luma", exampleLumaResult, { problems: [amber, red] }))).toBe("notWorking");
  // One kept before problems had colours is red.
  expect(runStatus(exampleRun("import-luma", exampleLumaResult, { problems: [{ what: "Luma was slow" }] }))).toBe(
    "notWorking",
  );
  expect(runStatus(exampleFailedRun("import-luma", "boom", { problems: [red] }))).toBe("failed");
});

it("says a run whose problems are all amber had problems, whatever else it did, unless it failed outright", () => {
  const problems = [{ code: "events.numbersUnread", what: "Badly formatted", tone: "amber" as const }];
  expect(runStatus(exampleRun("import-luma", exampleLumaResult, { problems }))).toBe("problems");
  expect(runStatus(exampleRun("import-luma", { ...exampleLumaResult, stoppedBy: "time" }, { problems }))).toBe(
    "problems",
  );
  expect(runStatus(exampleRun("import-luma", exampleLumaResult, { status: "unchanged", problems }))).toBe("problems");
  expect(runStatus(exampleRun("import-parliament", exampleImportResult, { problems }))).toBe("problems");
  expect(runStatus(exampleRun("read-gmail", exampleGmailResult, { problems }))).toBe("problems");
  expect(runStatus(exampleFailedRun("read-gmail", "boom", { problems }))).toBe("failed");
});

it("colours a run by how it ended: green done, applied or unchanged, amber held, stopped short or with problems, red failed or not working, none otherwise", () => {
  const amber = { code: "jobs.civicrmNumbersUnread", what: "Badly formatted", tone: "amber" as const };
  const red = { code: "jobs.couldntRead", what: "Couldn't read", tone: "red" as const };
  expect(runTone(exampleRun("import-parliament", exampleImportResult, { problems: [amber] }))).toBe("amber");
  expect(runTone(exampleRun("import-parliament", exampleImportResult, { problems: [amber, red] }))).toBe("red");
  expect(runTone(exampleRun("import-parliament", exampleImportResult))).toBe("green");
  expect(runTone(exampleRun("import-parliament", exampleImportResult, { status: "applied" }))).toBe("green");
  expect(runTone(exampleHeldImport)).toBe("amber");
  expect(runTone(exampleRun("import-luma", { ...exampleLumaResult, stoppedBy: "time" }))).toBe("amber");
  expect(runTone(exampleRun("import-luma", exampleLumaResult))).toBe("green");
  // postcodes.io failing leaves work for later too.
  expect(runTone(exampleFailedRun("import-parliament", "boom", {}))).toBe("red");
  expect(runTone(exampleRun("import-luma", exampleLumaResult, { status: "unchanged" }))).toBe("green");
  expect(runTone(exampleRun("import-parliament", exampleImportResult, { status: "discarded" }))).toBeUndefined();
  expect(runTone(undefined)).toBeUndefined();
});
