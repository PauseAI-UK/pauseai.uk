import { staffHref } from "@/lib/staff-links";
import { afterEach, expect, it, vi } from "vitest";
import { notifications } from "@/tests/notifications";
import { addRow, addStaff, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { query } from "@/lib/server/db.server";
import { asRun } from "@/lib/server/import-runs.server";
import { problem } from "@/lib/server/problems.server";
import { defineProblems } from "@/lib/problems";
import { alertStaffOfRun, jobFailed, jobProblems } from "./job-notifications.server";
import { notify, sweepNotifications } from "./notify.server";
import { dismiss, stripsOf } from "@/lib/notifications/records.server";
import { exampleLumaResult } from "../../app/(staff)/staff/_components/jobs/RunList.examples";

afterEach(() => vi.unstubAllEnvs());

const said = defineProblems("imports", { down: (p: { tries: number }) => `Luma was down ${p.tries} times` });

/** A run of Luma's import that fails, has a problem, or goes right. */
const run = (how: "failed" | "problems" | "ok") =>
  asRun("import-luma", "nightly", alertStaffOfRun, async () => {
    if (how === "failed") throw new Error("Luma answered 500");
    if (how === "problems") problem(said.down({ tries: 2 }));
    return { status: "ok", result: exampleLumaResult } as const;
  }).catch(() => undefined);

/** The kinds of notification open, oldest first. */
const open = async () =>
  (await query<{ kind: string }>("SELECT kind FROM notifications WHERE ended_at IS NULL ORDER BY id")).map(
    (row) => row.kind,
  );

describeWithDatabase("a job's notifications", () => {
  useTestDatabase();

  it("opens one when a run fails, another for new problems, and ends each when a run no longer bears it out", async () => {
    await notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await run("failed");
    expect(await open()).toEqual(["job-failed"]);
    await run("problems");
    expect(await open()).toEqual(["job-problems"]);
    // The sweep leaves it while the newest run still has problems.
    await sweepNotifications([jobFailed, jobProblems]);
    expect(await open()).toEqual(["job-problems"]);
    await run("ok");
    expect(await open()).toEqual([]);
  });

  it("ends at the sweep one whose job's newest run no longer bears it out, and shows each open as a strip", async () => {
    await notifications();
    await addStaff("jo@pauseai.uk");
    // A failed run, with both open, as runs kept without telling them leave them for the sweep to catch up with.
    await addRow("import_runs", { started_by: "nightly", status: "failed", result: {}, error: "Down" });
    await notify(jobFailed, { job: "import-luma" }, {});
    await notify(jobProblems, { job: "import-luma" }, {});
    const title = importRunsCopy.jobTitles["import-luma"];
    // The run failed, so the problems' strip, no longer true, waits for the sweep with none.
    const words = importRunsCopy.notifications;
    expect(await stripsOf({ kinds: [jobFailed, jobProblems] }, "jo@pauseai.uk")).toEqual([
      expect.objectContaining({
        title: words.importFailed.title(title),
        detail: words.importFailed.detail,
        action: words.see,
        href: staffHref.scheduledJob("luma"),
        tone: "red",
        yours: false,
        news: false,
      }),
    ]);
    await sweepNotifications([jobFailed, jobProblems]);
    expect(await open()).toEqual(["job-failed"]);
    // A to do isn't dismissed: it ends when it's done.
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM notifications WHERE ended_at IS NULL");
    expect(await dismiss(id, "jo@pauseai.uk", () => true)).toBe(false);
    await addRow("import_runs", { started_by: "nightly", result: {} });
    // A run went right since, so it has no strip, though it's open till the sweep.
    expect(await stripsOf({ kinds: [jobFailed, jobProblems] }, "jo@pauseai.uk")).toEqual([]);
    await sweepNotifications([jobFailed, jobProblems]);
    expect(await open()).toEqual([]);
  });
});
