import { staffHref } from "@/lib/staff-links";
import { afterEach, expect, it, vi } from "vitest";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { footed, notifications } from "@/tests/notifications";
import { query } from "./db.server";
import { defineProblems } from "@/lib/problems";
import { IMPORT_JOBS } from "@/lib/import-runs";
import { OutsideFailure } from "./outside-services/outside-failure.server";
import { problem } from "./problems.server";
import { asRun, runWentWrong, recordFailure, recordRun, startRunning, stopRunning } from "./import-runs.server";
import { latestRun, latestRuns, listRuns, runningJobs, runningNow } from "./import-run-lists.server";
import { importRunsCopy } from "@/lib/import-runs-copy";
import { alertStaffOfRun } from "@/lib/email/job-notifications.server";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "./organisation.server";
import { withAnotherTry } from "./another-try.server";
import {
  exampleImportResult,
  exampleLumaResult,
  exampleSendingResult,
  exampleTidyingResult,
} from "../../app/(staff)/staff/_components/jobs/RunList.examples";

/** Problems as a feature declares them, each with a code of its own. */
const said = defineProblems("imports", {
  eventUnloaded: "An event wouldn't load",
  hostUnloaded: "A host wouldn't load",
  postcodesDown: "Postcodes.io failed",
  disconnected: "Google disconnected an account",
  slow: "Parliament was slow",
  down: "Parliament was down",
  unmatched: (p: { count: number }) => `Messages that matched nothing: ${p.count}`,
});
type Said = ReturnType<typeof said.slow>;

const notes = importRunsCopy.notifications;

/** The email of a job's run failed with `error`, linking to its page at `link`. */
const failedBody = (error: string, link: string) =>
  footed([notes.importFailed.detail, "", notes.importFailed.error(error), "", `${notes.see}: ${link}`].join("\n"));

/** The email of a job's run with new problems, a line each, linking to its page at `link`. */
const problemsBody = (lines: string[], link: string) =>
  footed([notes.importProblems.detail, "", ...lines, "", `${notes.see}: ${link}`].join("\n"));

/** A run's work that ends as it says, having found `result`. */
const ended = <Result>(result: Result, status: "ok" | "unchanged" = "ok") => ({ status, result });

/** A sweep that does nothing, for a run of a job that has to hand one in. */
const noSweep = async () => {};

/** A nightly Parliament run as one was kept before problems had codes. */
const OLD_RUN = {
  job: "import-parliament",
  started_by: "nightly",
  result: {},
  problems: [{ what: "Parliament was slow", error: "503" }],
};

describeWithDatabase("the import log", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("emails staff when a job fails, once, until a run of it has worked", async () => {
    const sent = await notifications();
    const fail = (why: string) =>
      asRun("import-luma", "nightly", alertStaffOfRun, async () => {
        throw new Error(why);
      }).catch(() => {});
    await fail("Luma is down");
    await fail("Luma is still down");
    await asRun("import-luma", "nightly", alertStaffOfRun, async () => ended(exampleLumaResult, "unchanged"));
    await fail("Luma is down again");
    const words = importRunsCopy.notifications.importFailed;
    const luma = importRunsCopy.jobTitles["import-luma"];
    expect(sent.map((email) => [email.Subject, email.TextBody])).toEqual([
      [words.title(luma), failedBody("Luma is down", `https://pauseai.uk${staffHref.scheduledJob("luma")}`)],
      [words.title(luma), failedBody("Luma is down again", `https://pauseai.uk${staffHref.scheduledJob("luma")}`)],
    ]);
  });

  it("keeps what a run reports as problems on it, and emails once for each new one, not for the same again", async () => {
    const sent = await notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const run = (whats: Said[], after: Said[] = []) =>
      asRun("import-luma", "nightly", alertStaffOfRun, async () => {
        for (const what of whats) problem(what, new Error("503"));
        for (const what of after) problem(what);
        return { status: "ok", result: { ...exampleLumaResult, events: 1 } } as const;
      });
    await asRun("import-luma", "nightly", alertStaffOfRun, async () => {
      // One with an alert of its own: kept, but not emailed about again.
      problem(said.disconnected(), undefined, { told: true });
      return ended(exampleLumaResult);
    });
    await run([said.eventUnloaded()], [said.postcodesDown()]);
    await run([said.eventUnloaded(), said.postcodesDown()]);
    await run([said.eventUnloaded(), said.hostUnloaded()]);
    await run([]);
    await run([said.eventUnloaded()]);
    expect(await listRuns("import-luma")).toMatchObject([
      { problems: [{ code: "imports.eventUnloaded", what: "An event wouldn't load", said: "503" }] },
      { problems: [] },
      { problems: [{ what: "An event wouldn't load" }, { what: "A host wouldn't load" }] },
      { problems: [{ what: "An event wouldn't load" }, { what: "Postcodes.io failed" }] },
      {
        result: { events: 1 },
        problems: [{ what: "An event wouldn't load", said: "503" }, { what: "Postcodes.io failed" }],
      },
      { problems: [{ what: "Google disconnected an account", told: true }] },
    ]);
    expect(await latestRun("import-luma")).toMatchObject({
      status: "ok",
      problems: [{ what: "An event wouldn't load" }],
    });
    const words = importRunsCopy.notifications.importProblems;
    const luma = importRunsCopy.jobTitles["import-luma"];
    const link = `https://pauseai.uk${staffHref.scheduledJob("luma")}`;
    expect(sent.map((email) => [email.Subject, email.TextBody])).toEqual([
      [words.title(luma), problemsBody(["- An event wouldn't load 503", "- Postcodes.io failed"], link)],
      [words.title(luma), problemsBody(["- An event wouldn't load 503", "- A host wouldn't load 503"], link)],
      [words.title(luma), problemsBody(["- An event wouldn't load 503"], link)],
    ]);
  });

  it("tries a run that went wrong only in ways that pass by themselves again, emailing only once its last try goes wrong", async () => {
    const sent = await notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const slow = () => new OutsideFailure("luma", "timeout");
    /** A run of `job` with another try to come if `comes`, failing with `error`: whether it was kept as tried again. */
    const failing = async (comes: boolean, error: unknown, job: "import-luma" | "import-press" = "import-luma") =>
      (
        await withAnotherTry(comes, () =>
          asRun(job, "nightly", alertStaffOfRun, async () => {
            throw error;
          }),
        )
      ).triedAgain;
    /** A run of the Luma import with another try to come if `comes`, reporting each of `problems` with its error. */
    const reporting = async (comes: boolean, ...problems: [Said, unknown?][]) =>
      (
        await withAnotherTry(comes, () =>
          asRun("import-luma", "nightly", alertStaffOfRun, async () => {
            for (const [what, error] of problems) problem(what, error);
            return ended(exampleLumaResult);
          }),
        )
      ).triedAgain;
    const triedAgain = async () =>
      (await query<{ tried: boolean }>("SELECT tried_again AS tried FROM import_runs ORDER BY id")).map((r) => r.tried);

    // Luma slow, twice, then a last try: one email, about the last.
    expect(await failing(true, slow())).toBe(true);
    expect(await failing(true, slow())).toBe(true);
    expect(await runWentWrong("import-luma")).toBeNull();
    expect(sent).toEqual([]);
    expect(await failing(false, slow())).toBe(false);
    expect(sent).toHaveLength(1);
    // A run that went right after its tries: no email, and the one about the failure ends.
    expect(await failing(true, slow())).toBe(true);
    expect(await reporting(true)).toBe(false);
    // Problems that pass by themselves are tried again; one that doesn't, or has no failure behind it, isn't.
    expect(await reporting(true, [said.slow(), slow()])).toBe(true);
    expect(
      await reporting(true, [said.slow(), slow()], [said.down(), new OutsideFailure("luma", "unauthorised")]),
    ).toBe(false);
    expect(await reporting(true, [said.unmatched({ count: 2 })])).toBe(false);
    // A failure that isn't a service's, or one that doesn't pass, or a job that isn't tried again, emails at once.
    expect(await failing(true, new Error("a bug"))).toBe(false);
    expect(await failing(true, new OutsideFailure("luma", "unauthorised"))).toBe(false);
    expect(await failing(true, slow(), "import-press")).toBe(false);
    expect(await triedAgain()).toEqual([true, true, false, true, false, true, false, false, false, false, false]);
    // The refused key's failure follows the bug's, so it isn't new.
    expect(sent.map((email) => email.Subject)).toHaveLength(5);
  });

  it("doesn't email again about a problem with the same code, whatever it's about this time", async () => {
    const sent = await notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const letters = defineProblems("letters", {
      notSent: (p: { letter: number }) => `Letter ${p.letter} couldn't be sent`,
      copyNotSent: (p: { letter: number }) => `The copy of letter ${p.letter} couldn't be sent`,
    });
    const run = (...reported: ReturnType<typeof letters.notSent>[]) =>
      asRun(
        "send-mailings",
        "nightly",
        alertStaffOfRun,
        async () => {
          for (const one of reported) problem(one, new Error("Gmail answered 503"));
          return ended(exampleSendingResult);
        },
        noSweep,
      );
    await run(letters.notSent({ letter: 4127 }));
    await run(letters.notSent({ letter: 4128 }), letters.notSent({ letter: 4129 }));
    expect(sent).toHaveLength(1);
    // Another problem about the same letter is new.
    await run(letters.notSent({ letter: 4128 }), letters.copyNotSent({ letter: 4128 }));
    expect(sent.map((email) => email.TextBody)).toEqual([
      problemsBody(
        ["- Letter 4127 couldn't be sent Gmail answered 503"],
        `https://pauseai.uk${staffHref.scheduledJob("sending")}`,
      ),
      problemsBody(
        [
          "- Letter 4128 couldn't be sent Gmail answered 503",
          "- The copy of letter 4128 couldn't be sent Gmail answered 503",
        ],
        `https://pauseai.uk${staffHref.scheduledJob("sending")}`,
      ),
    ]);
    expect(await latestRun("send-mailings")).toMatchObject({
      problems: [
        { code: "letters.notSent", values: { letter: 4128 }, said: "Gmail answered 503" },
        { code: "letters.copyNotSent", values: { letter: 4128 } },
      ],
    });
  });

  it("doesn't email about a problem the run before kept by the same sentence, before problems had codes", async () => {
    const sent = await notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    // A run as one was kept then: its problem a sentence, with the error's words as `error`.
    await addRow("import_runs", OLD_RUN);
    await asRun("import-parliament", "nightly", alertStaffOfRun, async () => {
      problem(said.slow());
      return ended(exampleImportResult);
    });
    expect(sent).toEqual([]);
    await asRun("import-parliament", "nightly", alertStaffOfRun, async () => {
      problem(said.slow());
      problem(said.down());
      return ended(exampleImportResult);
    });
    expect(sent).toHaveLength(1);
    // The email says an old run's problem with its error's words, as a new one's.
    await query("DELETE FROM import_runs WHERE problems->0->>'code' IS NOT NULL");
    await asRun("import-parliament", "nightly", alertStaffOfRun, async () => ended(exampleImportResult));
    await addRow("import_runs", OLD_RUN);
    expect((await latestRun("import-parliament"))?.problems).toEqual([{ what: "Parliament was slow", error: "503" }]);
  });

  it("doesn't email again about a problem whose count alone has changed", async () => {
    const sent = await notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const count of [2, 3]) {
      await asRun("import-parliament", "nightly", alertStaffOfRun, async () => {
        problem(said.unmatched({ count }));
        return ended(exampleImportResult);
      });
    }
    expect(sent).toHaveLength(1);
  });

  it("leaves a problem with an alert of its own out of the email about another", async () => {
    const sent = await notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    await asRun("import-parliament", "nightly", alertStaffOfRun, async () => {
      problem(said.disconnected(), undefined, { told: true });
      problem(said.slow());
      return ended(exampleImportResult);
    });
    expect(sent.map((email) => email.TextBody)).toEqual([
      problemsBody(["- Parliament was slow"], `https://pauseai.uk${staffHref.scheduledJob("parliament")}`),
    ]);
    // Still on the run, for its page.
    expect(await latestRun("import-parliament")).toMatchObject({
      problems: [{ what: "Google disconnected an account", told: true }, { what: "Parliament was slow" }],
    });
  });

  it("emails about a failure after a run with problems, and about problems after a failure, as each is new", async () => {
    const sent = await notifications();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const slow = () =>
      asRun("import-parliament", "nightly", alertStaffOfRun, async () => {
        problem(said.slow());
        return ended(exampleImportResult);
      });
    await slow();
    await asRun("import-parliament", "nightly", alertStaffOfRun, async () => {
      problem(said.slow());
      throw new Error("then it went away");
    }).catch(() => {});
    await slow();
    expect(await listRuns("import-parliament")).toMatchObject([
      { status: "ok", problems: [{ what: "Parliament was slow" }] },
      { status: "failed", error: "then it went away", problems: [{ what: "Parliament was slow" }] },
      { status: "ok", problems: [{ what: "Parliament was slow" }] },
    ]);
    expect(sent.map((email) => email.Subject)).toEqual([
      importRunsCopy.notifications.importProblems.title(importRunsCopy.jobTitles["import-parliament"]),
      importRunsCopy.notifications.importFailed.title(importRunsCopy.jobTitles["import-parliament"]),
      importRunsCopy.notifications.importProblems.title(importRunsCopy.jobTitles["import-parliament"]),
    ]);
  });

  it("keeps how a run ended and what it found, and gives the caller all the work said, emailing nobody when it went well", async () => {
    const sent = await notifications();
    const done = await asRun("import-parliament", "jo@pauseai.uk", alertStaffOfRun, async () => ({
      status: "unchanged" as const,
      result: exampleImportResult,
      extra: 42,
    }));
    expect(done.extra).toBe(42);
    expect(await listRuns("import-parliament")).toMatchObject([
      { status: "unchanged", startedBy: "jo@pauseai.uk", result: exampleImportResult, problems: [] },
    ]);
    expect(sent).toEqual([]);
  });

  it("keeps each run with who started it and what it found, newest first, a job at a time", async () => {
    const id = await recordRun("import-parliament", "nightly", "ok", { problems: [] });
    await recordRun("import-senedd", "jo@pauseai.uk", "unchanged", { changes: {} });
    await recordFailure("import-senedd", "nightly", new Error("The Senedd answered 422"));
    await recordFailure("import-senedd", "nightly", "not an Error");
    // A failed run kept before how it failed was: why, in words alone.
    await addRow("import_runs", {
      job: "import-senedd",
      started_by: "nightly",
      status: "failed",
      error: "Down",
      at: sql("now() - interval '1 day'"),
    });
    await recordFailure(
      "import-ni-assembly",
      "nightly",
      new OutsideFailure("ni-assembly", "rate-limited", { status: 429 }),
    );
    expect(await query("SELECT error, failure FROM import_runs WHERE status = 'failed' ORDER BY id")).toEqual([
      { error: null, failure: { said: "The Senedd answered 422" } },
      { error: null, failure: { said: "not an Error" } },
      { error: "Down", failure: null },
      {
        error: null,
        failure: {
          said: "The Northern Ireland Assembly answered 429",
          service: "ni-assembly",
          kind: "rate-limited",
          status: 429,
        },
      },
    ]);
    expect(await latestRun("import-ni-assembly")).toMatchObject({
      error: "The Northern Ireland Assembly answered 429",
    });

    expect(await listRuns("import-senedd")).toMatchObject([
      {
        job: "import-senedd",
        status: "failed",
        startedBy: "nightly",
        error: "not an Error",
        result: {},
        decidedBy: null,
      },
      { status: "failed", startedBy: "nightly", error: "The Senedd answered 422", result: {} },
      { status: "unchanged", startedBy: "jo@pauseai.uk", error: null, result: { changes: {} } },
      { status: "failed", startedBy: "nightly", error: "Down", result: {} },
    ]);
    expect(await listRuns("import-parliament")).toMatchObject([{ id, status: "ok", result: { problems: [] } }]);
    expect(await latestRun("import-parliament")).toMatchObject({ id });
    expect(await latestRun("import-senedd")).toMatchObject({ error: "not an Error" });
    expect(await latestRun("import-controlai")).toBeUndefined();

    const newest = await latestRuns();
    expect(newest).toHaveLength(IMPORT_JOBS.length);
    expect(newest[IMPORT_JOBS.indexOf("import-parliament")]).toMatchObject({ id });
    expect(newest[IMPORT_JOBS.indexOf("import-senedd")]).toMatchObject({ error: "not an Error" });
    expect(newest[IMPORT_JOBS.indexOf("import-controlai")]).toBeUndefined();
  });

  it("throws on, emailing nobody, when a run can't be kept at all", async () => {
    const sent = await notifications();
    // JSON can't hold a BigInt.
    await expect(
      asRun(
        "import-parliament",
        "nightly",
        alertStaffOfRun,
        async () => ({ status: "ok", result: { ...exampleImportResult, n: BigInt(1) } }) as const,
      ),
    ).rejects.toThrow("BigInt");
    expect(await listRuns("import-parliament")).toEqual([]);
    expect(sent).toEqual([]);
  });

  it("sweeps the notifications once a run's work is done, where the job is the one that sweeps for the organisation", async () => {
    const swept: string[] = [];
    const sweep = (name: string) => async () => void swept.push(name);
    const tidy = () =>
      asRun("tidy-logs", "nightly", alertStaffOfRun, async () => ended(exampleTidyingResult), sweep("tidying"));
    // PauseAI UK's sending runs more often than its tidying, so the sending sweeps for it, and the tidying doesn't.
    await asRun(
      "send-mailings",
      "nightly",
      alertStaffOfRun,
      async () => {
        swept.push("sent");
        return ended(exampleSendingResult);
      },
      sweep("sending"),
    );
    await tidy();
    expect(swept).toEqual(["sent", "sending"]);
    // An organisation that doesn't run the sending has its tidying sweep.
    await inOrganisation({ ...ALLIANCE_ORGANISATION, parts: ["admin/scheduled-jobs"] }, tidy);
    expect(swept).toEqual(["sent", "sending", "tidying"]);
  });

  it("keeps a run whose sweep failed as failed, and throws it on", async () => {
    await expect(
      asRun(
        "send-mailings",
        "nightly",
        alertStaffOfRun,
        async () => ended(exampleSendingResult),
        async () => {
          throw new Error("Postmark answered 500");
        },
      ),
    ).rejects.toThrow("Postmark answered 500");
    expect(await listRuns("send-mailings")).toMatchObject([{ status: "failed", error: "Postmark answered 500" }]);
  });

  it("asRun keeps a failure and throws it on", async () => {
    await expect(
      asRun("import-parliament", "nightly", alertStaffOfRun, async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await listRuns("import-parliament")).toMatchObject([{ status: "failed", error: "boom", problems: [] }]);
  });

  it("lets one run of a job go at a time, until it ends or is older than any can be", async () => {
    expect(await runningNow("tidy-logs")).toBeUndefined();
    expect(await startRunning("tidy-logs", "nightly")).toBe(true);
    expect(await runningNow("tidy-logs")).toMatchObject({ startedBy: "nightly" });
    expect(await startRunning("tidy-logs", "sam@pauseai.uk")).toBe(false);
    expect(await startRunning("import-parliament", "sam@pauseai.uk")).toBe(true);
    await stopRunning("tidy-logs");
    expect(await startRunning("tidy-logs", "sam@pauseai.uk")).toBe(true);
    await query("UPDATE job_presses SET started_at = now() - interval '6 minutes' WHERE job = 'tidy-logs'");
    expect(await runningNow("tidy-logs")).toBeUndefined();
    expect(await startRunning("tidy-logs", "jo@pauseai.uk")).toBe(true);
  });

  it("says every job's run going now in one list, in the jobs' order", async () => {
    await startRunning("tidy-logs", "nightly");
    await startRunning("import-parliament", "sam@pauseai.uk");
    await query("UPDATE job_presses SET started_at = now() - interval '6 minutes' WHERE job = 'import-parliament'");
    const running = await runningJobs();
    expect(running).toHaveLength(IMPORT_JOBS.length);
    expect(running[IMPORT_JOBS.indexOf("tidy-logs")]).toEqual({ startedBy: "nightly", startedAt: expect.any(Date) });
    expect(running[IMPORT_JOBS.indexOf("import-parliament")]).toBeUndefined();
  });

  it("has nothing to tell of a job that has never run", async () => {
    expect(await runWentWrong("import-edm")).toBeNull();
  });
});
