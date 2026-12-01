import { afterEach, expect, it, vi } from "vitest";
import { notifications } from "@/tests/notifications";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { saveStaffAccount } from "@/lib/accounts/staff-accounts.server";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { query } from "@/lib/server/db.server";
import { asRun } from "@/lib/server/import-runs.server";
import { problem } from "@/lib/server/problems.server";
import { defineProblems } from "@/lib/problems";
import { alertStaffOfRun, jobFailed, jobProblems } from "./job-notifications.server";
import { dismiss, notify, stripsOf, sweepNotifications } from "./notify.server";
import { emailCopy } from "./copy";

afterEach(() => vi.unstubAllEnvs());

const said = defineProblems("imports", { down: (p: { tries: number }) => `Luma was down ${p.tries} times` });

/** A run of Luma's import that fails, has a problem, or goes right. */
const run = (how: "failed" | "problems" | "ok") =>
  asRun("import-luma", "nightly", alertStaffOfRun, async () => {
    if (how === "failed") throw new Error("Luma answered 500");
    if (how === "problems") problem(said.down({ tries: 2 }));
    return { status: "ok", result: {} } as const;
  }).catch(() => undefined);

/** The kinds of notification open, oldest first. */
const open = async () =>
  (await query<{ kind: string }>("SELECT kind FROM notifications WHERE ended_at IS NULL ORDER BY id")).map(
    (row) => row.kind,
  );

describeWithDatabase("a job's notifications", () => {
  useTestDatabase();

  it("opens one when a run fails, another for new problems, and ends each when a run no longer bears it out", async () => {
    notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await run("failed");
    expect(await open()).toEqual(["job-failed"]);
    await run("problems");
    expect(await open()).toEqual(["job-problems"]);
    // The sweep leaves it while the newest run still has problems.
    await sweepNotifications([jobFailed, jobProblems], undefined);
    expect(await open()).toEqual(["job-problems"]);
    await run("ok");
    expect(await open()).toEqual([]);
  });

  it("ends at the sweep one whose job's newest run no longer bears it out, and shows each open as a strip", async () => {
    notifications();
    await saveStaffAccount("jo@pauseai.uk", [], "test");
    // A failed run, with both open, as runs kept without telling them leave them for the sweep to catch up with.
    await query(
      `INSERT INTO import_runs (job, started_by, status, result, error) VALUES ('import-luma', 'nightly', 'failed', '{}', 'Down')`,
    );
    await notify(jobFailed, { job: "import-luma" }, {}, undefined);
    await notify(jobProblems, { job: "import-luma" }, {}, undefined);
    const title = importRunsCopy.jobTitles["import-luma"];
    expect(await stripsOf([jobFailed, jobProblems], "jo@pauseai.uk")).toEqual([
      expect.objectContaining({
        title: importRunsCopy.notifications.importFailed.subject(title),
        detail: emailCopy.jobNotifications.failedClears,
        action: emailCopy.jobNotifications.see,
        href: "/staff/scheduled-jobs/luma",
        tone: "red",
        whose: "others",
        news: false,
      }),
      expect.objectContaining({ tone: "amber", detail: emailCopy.jobNotifications.problemsClears }),
    ]);
    await sweepNotifications([jobFailed, jobProblems], undefined);
    expect(await open()).toEqual(["job-failed"]);
    // A to do isn't dismissed: it ends when it's done.
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM notifications WHERE ended_at IS NULL");
    expect(await dismiss(id, "jo@pauseai.uk")).toBe(false);
    await query(
      `INSERT INTO import_runs (job, started_by, status, result) VALUES ('import-luma', 'nightly', 'ok', '{}')`,
    );
    // A run went right since, so it has no strip, though it's open till the sweep.
    expect(await stripsOf([jobFailed, jobProblems], "jo@pauseai.uk")).toEqual([]);
    await sweepNotifications([jobFailed, jobProblems], undefined);
    expect(await open()).toEqual([]);
  });
});
