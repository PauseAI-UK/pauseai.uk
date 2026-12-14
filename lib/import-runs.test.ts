import { expect, it } from "vitest";
import {
  asList,
  IMPORT_JOBS,
  importPath,
  isImportJob,
  jobAt,
  jobBySlug,
  jobsOf,
  jobSchedule,
  nextRun,
  organisationsRunning,
  runStatus,
  runTone,
} from "./import-runs";
import { PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION, type Organisation } from "./organisations";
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

it("lists a job's newest run, or none", () => {
  expect(asList("run")).toEqual(["run"]);
  expect(asList(undefined)).toEqual([]);
});

it("gives each job a page of its own, and finds the job from its page's slug", () => {
  expect(importPath("import-parliament")).toBe("/staff/admin/scheduled-jobs/parliament");
  for (const job of IMPORT_JOBS) expect(jobBySlug(importPath(job).split("/").pop()!)).toBe(job);
  expect(jobBySlug("history")).toBeUndefined();
  // An organisation has the jobs its entry lists, in the jobs' order, and only their pages.
  const some: Organisation = { ...TREATY_ORGANISATION, jobs: ["tidy-logs", "import-civicrm"] };
  expect(organisationsRunning("import-civicrm", [some, TREATY_ORGANISATION])).toEqual([some]);
  expect(organisationsRunning("import-luma", [some, PAUSEAI_UK_ORGANISATION])).toEqual([PAUSEAI_UK_ORGANISATION]);
  expect(jobsOf(some)).toEqual(["import-civicrm", "tidy-logs"]);
  // One that lists the jobs it leaves out has every other.
  const most: Organisation = { ...TREATY_ORGANISATION, jobs: { allBut: ["import-luma", "tidy-logs"] } };
  expect(organisationsRunning("import-luma", [some, most])).toEqual([]);
  expect(organisationsRunning("import-civicrm", [most])).toEqual([most]);
  expect(jobsOf(most)).toEqual(IMPORT_JOBS.filter((job) => job !== "import-luma" && job !== "tidy-logs"));
  // PauseAI UK has every job but the list of postal codes, and AI Treaty Now the list, Luma and the tidying.
  expect(jobsOf(PAUSEAI_UK_ORGANISATION)).toEqual(IMPORT_JOBS.filter((job) => job !== "import-postal-codes"));
  expect(jobsOf(TREATY_ORGANISATION)).toEqual(["import-luma", "tidy-logs", "import-postal-codes"]);
  expect(jobAt("civicrm", some)).toBe("import-civicrm");
  expect(jobAt("luma", some)).toBeUndefined();
  expect(jobAt("history", some)).toBeUndefined();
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
