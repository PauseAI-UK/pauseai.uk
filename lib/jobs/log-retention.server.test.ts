import { expect, it } from "vitest";
import { addRow, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { query } from "@/lib/server/db.server";
import { IMPORT_JOBS, nextRun, organisationsRunning } from "@/lib/import-runs";
import { WRONG_IN_A_ROW } from "@/lib/oversight/health";
import { checkHealth } from "@/lib/oversight/health.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { tidyLogs } from "./log-retention.server";

/** Adds a run of `job`, `age` ago, ok unless `status` says. Returns its ID. */
async function run(job: string, age: string, status = "ok"): Promise<number> {
  const row = await addRow("import_runs", { job, at: sql(`now() - interval '${age}'`), status });
  return row.id;
}

/** Adds an audit log entry, `age` ago. Returns its ID. */
async function entry(action: string, details: object, age: string): Promise<number> {
  const row = await addRow("audit_log", { action, details, at: sql(`now() - interval '${age}'`) });
  return row.id;
}

const ids = async (table: string) =>
  (await query<{ id: number }>(`SELECT id::int AS id FROM ${table} ORDER BY id`)).map((r) => r.id);

describeWithDatabase("tidying the logs", () => {
  useTestDatabase();

  it("keeps a 5-minute job's runs a week, and a nightly job's a month", async () => {
    await query("DELETE FROM import_runs");
    await run("import-luma", "8 days");
    const frequentNew = await run("import-luma", "6 days");
    await run("import-parliament", "32 days");
    const nightlyNew = await run("import-parliament", "20 days");
    expect(await tidyLogs()).toEqual({ importRuns: 2, auditEntries: 0 });
    expect(await ids("import_runs")).toEqual([frequentNew, nightlyNew]);
  });

  it("keeps each job's newest run however old, and a held import until it's decided", async () => {
    await query("DELETE FROM import_runs");
    const held = await run("import-parliament", "60 days", "held");
    await run("import-parliament", "50 days", "applied");
    const newest = await run("import-parliament", "40 days", "unchanged");
    const onlyRun = await run("import-civicrm", "90 days");
    expect(await tidyLogs()).toEqual({ importRuns: 1, auditEntries: 0 });
    expect(await ids("import_runs")).toEqual([held, newest, onlyRun]);
  });

  it("keeps the audit log a month, but a politician's history while they're here", async () => {
    const polly = await addTestPolitician();
    const [{ email }] = await query<{ email: string }>(
      "SELECT lower(email) AS email FROM notable_people WHERE id = $1",
      [polly],
    );
    await query("DELETE FROM audit_log");
    const kept = [
      await entry("view supporter", { id: 1 }, "20 days"),
      await entry("add politician", { id: polly }, "90 days"),
      await entry("edit politician", { id: polly }, "90 days"),
      await entry("set status", { politicianId: polly }, "90 days"),
      await entry("block address", { address: email }, "90 days"),
      await entry("unblock address", { address: email, note: "Fixed" }, "90 days"),
    ];
    await entry("view supporter", { id: 1 }, "40 days");
    await entry("erase supporter", { id: 1 }, "40 days");
    await entry("block address", { address: "jane@example.com" }, "40 days");
    await entry("remove politician", { id: 999 }, "40 days");
    await entry("set status", { politicianId: 999 }, "40 days");
    expect(await tidyLogs()).toEqual({ importRuns: 0, auditEntries: 5 });
    expect(await ids("audit_log")).toEqual(kept);
  });

  it.each(IMPORT_JOBS)(
    "keeps the runs the health check's rule reads, so %s failing at three scheduled times in a row turns its check bad",
    async (job) => {
      await inOrganisation(organisationsRunning(job)[0], async () => {
        // Three of its scheduled times in a row, the furthest apart its schedule has them: a monthly job's
        // across July and August.
        const first = nextRun(job, new Date("2026-06-30T12:00:00Z"));
        const second = nextRun(job, first);
        const third = nextRun(job, second);
        const now = new Date();
        /** A failed run at one of the times, as long before now as that time is before the third. */
        const failedAt = (time: Date) =>
          addRow("import_runs", {
            job,
            status: "failed",
            failure: { said: "It broke" },
            at: new Date(now.getTime() - (third.getTime() - time.getTime())),
          });
        await failedAt(first);
        await failedAt(second);
        // The tidying runs every night, so it has run since the second time, and runs again after the third.
        await tidyLogs();
        await failedAt(third);
        await tidyLogs();
        expect((await checkHealth("technical/database-and-jobs", now))!.checks.jobs).toMatchObject({
          status: "bad",
          goingWrong: [{ job, runs: WRONG_IN_A_ROW }],
        });
      });
    },
  );
});
