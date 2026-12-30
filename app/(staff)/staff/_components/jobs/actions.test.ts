import { staffHref } from "@/lib/staff-links";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { query } from "@/lib/server/db.server";
import { notifications } from "@/tests/notifications";
import { runningNow } from "@/lib/server/import-run-lists.server";
import { getPolitician } from "@/lib/politicians/records.server";
import { createSession } from "@/lib/accounts/auth.server";
import { addRow, addStaff, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { expectForbidden, expectRedirect, requestCookies } from "@/tests/next-headers";
import { decideImport, readAgainNow, runJobNow } from "./actions";

vi.mock("next/headers", () => import("@/tests/next-headers"));
// revalidatePath needs a Next request; here it only needs to have been asked.
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));
// Reading an email again is the letters inbox's own, tested with it (lib/letters/letters-inbox-reading.server.test.ts).
const { readAgain } = vi.hoisted(() => ({ readAgain: vi.fn() }));
vi.mock("@/lib/jobs/inbox-notifications.server", async (actual) => ({
  ...(await actual<typeof import("@/lib/jobs/inbox-notifications.server")>()),
  readAgain,
}));
// Next's after() only works inside a request. Here it keeps what it's given, for each test to run when it says.
const later = vi.hoisted(() => [] as (() => Promise<unknown>)[]);
vi.mock("next/server", async (importActual) => ({
  ...(await importActual<typeof import("next/server")>()),
  after: (work: () => Promise<unknown>) => void later.push(work),
}));

/** Runs what a button left to do once it has answered, as Next does once the page has gone. */
async function afterwards() {
  while (later.length > 0) await later.shift()!();
}

function form(fields: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const runs = () => query('SELECT job, status, started_by AS "startedBy" FROM import_runs ORDER BY id');

/** A nightly Senedd import held for staff to decide on, with nothing in it. */
const HELD = {
  job: "import-senedd",
  started_by: "nightly",
  status: "held",
  result: { changes: {}, members: [], endings: [] },
};

describeWithDatabase("the scheduled jobs' Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession("jo@pauseai.uk"));
    await addStaff("jo@pauseai.uk");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("change nothing without a session", async () => {
    requestCookies.clear();
    const attempts = [
      () => runJobNow("check-mps"),
      () => runJobNow("nothing"),
      () => decideImport(form({ id: "1", job: "import-parliament", decision: "apply" })),
      () => readAgainNow(form({ message: "m1" })),
    ];
    for (const attempt of attempts) expect(await expectRedirect(attempt)).toBe("/staff/login");
    expect(await query("SELECT count(*)::int AS n FROM import_runs")).toEqual([{ n: 0 }]);
  });

  it("a job's button answers before its run, with the job marked running by the staff member", async () => {
    expect(await runJobNow("tidy-logs")).toEqual({ ok: true });
    expect(await runningNow("tidy-logs")).toMatchObject({ startedBy: "jo@pauseai.uk" });
    expect(await runs()).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    await afterwards();
    expect(await runs()).toEqual([{ job: "tidy-logs", status: "unchanged", startedBy: "jo@pauseai.uk" }]);
    expect(await runningNow("tidy-logs")).toBeUndefined();
  });

  it("a job's button keeps the error when Netlify won't start the run, leaving the job free to run", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    vi.stubEnv("CRON_SECRET", "s3cret");
    server.use(
      http.post(
        "https://pauseai.uk/.netlify/functions/run-job-background",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    expect(await runJobNow("tidy-logs")).toEqual({ ok: true });
    expect(await query("SELECT kind, route, words FROM errors_seen")).toEqual([
      { kind: "action", route: staffHref.scheduledJob("tidying"), words: "Netlify answered <n>" },
    ]);
    expect(await runningNow("tidy-logs")).toBeUndefined();
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("a job's button runs it as the staff member, here ControlAI's letter, and keeps a failure rather than crashing the page", async () => {
    const id = await addTestPolitician();
    expect(await runJobNow("import-controlai")).toEqual({ ok: true });
    await afterwards();
    expect((await getPolitician(id))!.statuses["controlai-letter"]).toMatchObject({ updatedBy: "controlai" });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    // Its own page, the overview, and the home page's actions.
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");

    await notifications();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.get("https://controlai.org/uk-pm-letter", () => new HttpResponse(null, { status: 500 })));
    revalidatePath.mockClear();
    // Done all the same: the run's failure is in the job's log, on the page it refreshes.
    expect(await runJobNow("import-controlai")).toEqual({ ok: true });
    await afterwards();
    // The failed run goes to the admins, as nobody deals with technical things here.
    expect(error.mock.calls).toEqual([]);
    expect(await query("SELECT DISTINCT recipient FROM notification_sends")).toEqual([
      { recipient: "admin@pauseai.uk" },
    ]);
    expect(await runs()).toEqual([
      { job: "import-controlai", status: "ok", startedBy: "jo@pauseai.uk" },
      { job: "import-controlai", status: "failed", startedBy: "jo@pauseai.uk" },
    ]);
    // The crash is kept as an error too, as a scheduled run's is, and the job's page still refreshes to show the run.
    expect(await query("SELECT kind, route, name, words FROM errors_seen")).toEqual([
      {
        kind: "action",
        route: staffHref.scheduledJob("controlai"),
        name: "OutsideFailure",
        words: "ControlAI answered <n> for <url>",
      },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("the Luma import's button copies the Luma calendar as the staff member", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    await runJobNow("import-luma");
    await afterwards();
    expect(await runs()).toEqual([{ job: "import-luma", status: "ok", startedBy: "jo@pauseai.uk" }]);
    expect(await query("SELECT count(*)::int AS n FROM luma_events")).toEqual([{ n: 11 }]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("the Gmail reading's button reads the connected Gmail as the staff member", async () => {
    await runJobNow("read-gmail");
    await afterwards();
    expect(await runs()).toEqual([{ job: "read-gmail", status: "unchanged", startedBy: "jo@pauseai.uk" }]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("the sending's button sends what's waiting, and the tidying's tidies the logs, each as the staff member", async () => {
    await runJobNow("send-mailings");
    await afterwards();
    expect(await runs()).toEqual([{ job: "send-mailings", status: "unchanged", startedBy: "jo@pauseai.uk" }]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    await runJobNow("tidy-logs");
    await afterwards();
    expect(await runs()).toEqual([
      { job: "send-mailings", status: "unchanged", startedBy: "jo@pauseai.uk" },
      { job: "tidy-logs", status: "unchanged", startedBy: "jo@pauseai.uk" },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("an import's button imports its body's members", async () => {
    await runJobNow("import-senedd");
    await afterwards();
    expect(await runs()).toEqual([{ job: "import-senedd", status: "applied", startedBy: "jo@pauseai.uk" }]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("a job's button keeps a failure rather than crashing the page", async () => {
    await notifications();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.get("https://business.senedd.wales/*", () => new HttpResponse(null, { status: 500 })));
    await runJobNow("import-senedd");
    await afterwards();
    // The failed run goes to the admins, as nobody deals with technical things here.
    expect(error.mock.calls).toEqual([]);
    expect(await query("SELECT DISTINCT recipient FROM notification_sends")).toEqual([
      { recipient: "admin@pauseai.uk" },
    ]);
    expect(await runs()).toEqual([{ job: "import-senedd", status: "failed", startedBy: "jo@pauseai.uk" }]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("decideImport applies or discards a held import, and says one has gone that's held no longer, showing the page as it is", async () => {
    await addRow("import_runs", HELD);
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM import_runs");
    const discard = form({ id: String(id), job: "import-senedd", decision: "discard" });
    expect(await decideImport(discard)).toEqual({ ok: true });
    expect(await query("SELECT status, decided_by FROM import_runs")).toEqual([
      { status: "discarded", decided_by: "jo@pauseai.uk" },
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    // Decided already, as when someone else got there first, or a newer run replaced it.
    revalidatePath.mockClear();
    expect(await decideImport(form({ id: String(id), job: "import-senedd", decision: "apply" }))).toEqual({
      ok: false,
      reason: "gone",
    });
    expect(await query("SELECT status FROM import_runs")).toEqual([{ status: "discarded" }]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("decideImport throws on a form without its import, its job or its decision, which the form fills in itself", async () => {
    await addRow("import_runs", HELD);
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM import_runs");
    await expect(decideImport(form({ id: String(id), job: "import-senedd", decision: "maybe" }))).rejects.toThrow(
      "without its decision",
    );
    await expect(decideImport(form({ id: "x", job: "import-senedd", decision: "apply" }))).rejects.toThrow(
      `"id" isn't a row's ID`,
    );
    await expect(decideImport(form({ id: String(id), job: "sync-politicians", decision: "apply" }))).rejects.toThrow(
      "a job that holds none",
    );
    await expect(decideImport(form({ id: String(id), decision: "apply" }))).rejects.toThrow("a job that holds none");
    expect(await query("SELECT status FROM import_runs")).toEqual([{ status: "held" }]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("throws on a name that isn't a job's, which the page fills in itself, and runs nothing", async () => {
    await expect(runJobNow("nothing")).rejects.toThrow("a name that isn't a job's");
    await expect(runJobNow("toString")).rejects.toThrow("a name that isn't a job's");
    expect(await query("SELECT count(*)::int AS n FROM import_runs")).toEqual([{ n: 0 }]);
    expect(await query("SELECT 1 FROM job_presses")).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("starts nothing while a press of the job is running, and takes over one older than any can run", async () => {
    const runs = () => query("SELECT 1 FROM import_runs WHERE job = 'tidy-logs'");
    await addRow("job_presses", { job: "tidy-logs", started_by: "sam@pauseai.uk" });
    await runJobNow("tidy-logs");
    await afterwards();
    expect(await runs()).toHaveLength(0);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    await query("UPDATE job_presses SET started_at = now() - interval '17 minutes'");
    await runJobNow("tidy-logs");
    await afterwards();
    expect(await runs()).toHaveLength(1);
    expect(await query("SELECT 1 FROM job_presses")).toEqual([]);
  });

  it("Read again reads an email again for those who open Correspondence; done once relayed, else refused with what it made of it", async () => {
    await query("UPDATE staff_permissions SET permissions = '{}' WHERE email = 'jo@pauseai.uk'");
    await expectForbidden(() => readAgainNow(form({ message: "m1" })));
    expect(readAgain).not.toHaveBeenCalled();
    await query(
      "UPDATE staff_permissions SET permissions = '{politicians/correspondence}' WHERE email = 'jo@pauseai.uk'",
    );
    readAgain.mockResolvedValueOnce("stranger").mockResolvedValueOnce("relayed");
    expect(await readAgainNow(form({ message: " m1 " }))).toEqual({ ok: false, reason: "stranger" });
    expect(readAgain).toHaveBeenCalledWith("m1");
    expect(await readAgainNow(form({ message: "m1" }))).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });
});
