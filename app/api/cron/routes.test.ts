import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { query, queryAsOwner } from "@/lib/server/db.server";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { startRunning } from "@/lib/server/import-runs.server";
import { listRuns, runningNow } from "@/lib/server/import-run-lists.server";
import { addRow, addRows, connectTestGmail, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { JOBS, TRY_AGAIN } from "@/lib/import-runs";

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "s3cret");
  vi.stubEnv("CIVICRM_CHAPTER_KEY", "key");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_ID", "id");
  vi.stubEnv("CIVICRM_ACCESS_CLIENT_SECRET", "secret");
  vi.stubEnv("LUMA_API_KEY", "k");
});
afterEach(() => vi.unstubAllEnvs());

// Each job's own route, by its name.
const ROUTES = import.meta.glob<{ POST: (request: Request) => Promise<Response> }>("./*/route.ts");

/** A POST to the job's route, as the background function makes it. */
async function call(job: string, authorization = "Bearer s3cret", body?: string) {
  const { POST } = await ROUTES[`./${job}/route.ts`]();
  return POST(new Request(`https://pauseai.uk/api/cron/${job}`, { method: "POST", headers: { authorization }, body }));
}

/** A call to tidy the logs, with `body`. */
const tidy = (body: string) => call("tidy-logs", undefined, body);

const answer = async (job: string) => (await call(job)).json();

it("has a route for each job, and none for anything else", () => {
  const jobs = Object.keys(ROUTES).map((path) => path.split("/")[1]);
  expect(jobs.sort()).toEqual(Object.keys(JOBS).sort());
});

describeWithDatabase("POST /api/cron/<job>", () => {
  useTestDatabase();

  it("runs a job for the organisation the call names, or its address's when it names none, and refuses one there isn't, or one the job doesn't run for", async () => {
    expect((await tidy(JSON.stringify({ org: 99 }))).status).toBe(400);
    const forAlliance = JSON.stringify({ org: ALLIANCE_ORGANISATION.id });
    // The Senedd's members are PauseAI UK's alone.
    expect((await call("import-senedd", undefined, forAlliance)).status).toBe(400);
    expect(await queryAsOwner("SELECT 1 FROM import_runs")).toEqual([]);
    expect((await tidy(forAlliance)).status).toBe(200);
    expect((await tidy("")).status).toBe(200);
    expect(await queryAsOwner("SELECT org_id AS org, job FROM import_runs ORDER BY id")).toEqual([
      { org: ALLIANCE_ORGANISATION.id, job: "tidy-logs" },
      { org: PAUSEAI_UK_ORGANISATION.id, job: "tidy-logs" },
    ]);
  });

  it("fails when an import does, keeping the run", async () => {
    server.use(http.get("https://business.senedd.wales/*", () => new HttpResponse(null, { status: 500 })));
    await expect(call("import-senedd")).rejects.toThrow();
    expect(await query("SELECT job, status FROM import_runs ORDER BY id")).toEqual([
      { job: "import-senedd", status: "failed" },
    ]);
    // It's no longer going, so the next run goes.
    expect(await runningNow("import-senedd")).toBeUndefined();
  });

  it("asks to be tried again when a run with another try to come fails only as a service down would, keeping it as tried again", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    server.use(http.get("https://business.senedd.wales/*", () => new HttpResponse(null, { status: 500 })));
    const again = JSON.stringify({ again: true });
    const res = await call("import-senedd", undefined, again);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(TRY_AGAIN);
    // With no try to come, it fails, as any run does.
    await expect(call("import-senedd")).rejects.toThrow();
    expect(await query("SELECT status, tried_again AS tried FROM import_runs ORDER BY id")).toEqual([
      { status: "failed", tried: true },
      { status: "failed", tried: false },
    ]);
  });

  it("asks to be tried again for a run that finished with only problems that pass by themselves", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(
      http.get("https://public-api.luma.com/v1/events/guests/list", () => new HttpResponse(null, { status: 503 })),
    );
    expect(await (await call("import-luma", undefined, JSON.stringify({ again: true }))).json()).toEqual(TRY_AGAIN);
    expect(await query("SELECT status, tried_again AS tried FROM import_runs")).toEqual([
      { status: "ok", tried: true },
    ]);
  });

  it("answers as the run did when it went right, whether or not another try comes", async () => {
    expect(await (await tidy(JSON.stringify({ again: true }))).json()).not.toEqual(TRY_AGAIN);
    expect(await query("SELECT tried_again AS tried FROM import_runs")).toEqual([{ tried: false }]);
  });

  it("doesn't run a job while a staff member's run of it is going, and says so", async () => {
    await startRunning("import-parliament", "jo@pauseai.uk");
    const res = await call("import-parliament");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ stoppedBy: "running" });
    expect(await query("SELECT count(*)::int AS n FROM import_runs")).toEqual([{ n: 0 }]);
  });

  it("imports each body's members, and says what changed", async () => {
    // No politicians yet, so each body's are added.
    expect(await answer("import-parliament")).toEqual({ status: "applied", added: 4, changed: 0, left: 0 });
    expect(await answer("import-scottish-parliament")).toEqual({ status: "applied", added: 1, changed: 0, left: 0 });
    expect(await answer("import-senedd")).toEqual({ status: "applied", added: 1, changed: 0, left: 0 });
    expect(await answer("import-ni-assembly")).toEqual({ status: "applied", added: 1, changed: 0, left: 0 });
  });

  it("reads ControlAI's statement and says what it did", async () => {
    await answer("import-parliament");
    expect(await answer("import-controlai-statement")).toMatchObject({ supporters: 5, matched: 2, added: 2 });
  });

  it("reads the EDM's signers and says what it did", async () => {
    await answer("import-parliament");
    expect(await answer("import-edm")).toMatchObject({ signers: 2, matched: 2, added: 2 });
  });

  it("reads ControlAI's letter and says what it did", async () => {
    // No politicians yet, so nobody matches.
    expect(await answer("import-controlai")).toMatchObject({ signatories: 6, matched: 0, added: 0 });
  });

  it("copies the fixture calendar and says what it did", async () => {
    expect(await answer("import-luma")).toMatchObject({
      events: 11,
      eventsSynced: 11,
      eventsLeft: 0,
      people: 6,
      contacts: 3,
    });
  });

  it("waits for Luma's key on the schedule's run, rather than failing, though a staff member's runs all the same", async () => {
    vi.stubEnv("LUMA_API_KEY", "");
    expect(await answer("import-luma")).toEqual({ waitingForKey: true });
    expect(await queryAsOwner("SELECT 1 FROM import_runs")).toEqual([]);
    await expect(call("import-luma", undefined, JSON.stringify({ startedBy: "jo@pauseai.uk" }))).rejects.toThrow();
    expect(await query("SELECT job, status FROM import_runs")).toEqual([{ job: "import-luma", status: "failed" }]);
  });

  it("copies the fixture's UK chapter contacts from CiviCRM and says what it did", async () => {
    // Kit's unsubscribe, and Casey's hold; with no members here, each contact is a new supporter.
    expect(await answer("import-civicrm")).toEqual({
      contacts: 11,
      added: 11,
      changed: 0,
      gone: 0,
      optOuts: 1,
      blocked: 1,
      supportersAdded: 11,
      linked: 11,
    });
  });

  it("reads each connected Gmail, says what it found, and keeps the run as the schedule's", async () => {
    await connectTestGmail("jo@pauseai.uk");
    expect(await answer("read-gmail")).toEqual({
      accounts: [{ account: "jo@pauseai.uk", replies: 0, autoReplies: 0, bounces: 0 }],
    });
    expect(await listRuns("read-gmail")).toMatchObject([{ startedBy: "nightly", status: "unchanged" }]);
  });

  it("starts the mailings due and sends, saying what it did and what's left", async () => {
    expect(await answer("send-mailings")).toEqual({
      started: [],
      sent: 0,
      skipped: 0,
      failed: 0,
      left: 0,
      waiting: [],
      queue: { sent: 0, left: 0 },
      broadcasts: { started: [], sent: 0, skipped: 0, failed: 0, waiting: 0, left: 0 },
    });
  });

  it("surveys the press and says what it found", async () => {
    // Searched already today, and nothing found waits to be read.
    await query("UPDATE press_search SET searched_to = $1", [new Date().toISOString().slice(0, 10)]);
    expect(await answer("import-press")).toEqual({
      searched: 0,
      found: 0,
      read: 0,
      known: 0,
      unreadable: 0,
      waiting: 0,
      notOurs: 0,
      left: 0,
      told: 0,
    });
  });

  it("loads the postal codes of the country of an organisation that keeps a list, and not PauseAI UK's", async () => {
    const forAlliance = JSON.stringify({ org: ALLIANCE_ORGANISATION.id });
    const res = await call("import-postal-codes", undefined, forAlliance);
    // The fixture's file of the US's: five ZIP codes, one of them twice.
    expect(await res.json()).toEqual({ codes: 8, added: 8, changed: 0 });
    expect(await queryAsOwner("SELECT DISTINCT org_id AS org FROM postcode_places")).toEqual([
      { org: ALLIANCE_ORGANISATION.id },
    ]);
    // PauseAI UK looks its postcodes up one at a time, so the job doesn't run for it.
    expect((await call("import-postal-codes")).status).toBe(400);
  });

  it("tidies the logs and the empty drafts, and says how much went", async () => {
    await addRows("import_runs", { at: sql("now() - interval '8 days'") }, { at: sql("now()") });
    await addRow("mailings", {
      provider: "gmail",
      title: "",
      audience: "politicians",
      filter: { list: "politicians", params: {} },
      body: { type: "doc", content: [] },
      created_by: "jo@pauseai.uk",
      opened_at: sql("now() - interval '2 days'"),
    });
    expect(await answer("tidy-logs")).toEqual({
      importRuns: 1,
      auditEntries: 0,
      drafts: 1,
      errors: 0,
      signingRequests: 0,
    });
  });

  it("keeps a run as whoever the call says started it, and runs one they marked running already", async () => {
    await startRunning("tidy-logs", "jo@pauseai.uk");
    // Marked by its starter, the run is theirs to go on with.
    expect((await tidy(JSON.stringify({ startedBy: "jo@pauseai.uk", marked: true }))).status).toBe(200);
    expect(await runningNow("tidy-logs")).toBeUndefined();
    await tidy(JSON.stringify({ startedBy: "sam@pauseai.uk" }));
    await tidy(JSON.stringify({}));
    expect((await listRuns("tidy-logs")).map((run) => run.startedBy)).toEqual([
      "nightly",
      "sam@pauseai.uk",
      "jo@pauseai.uk",
    ]);
  });

  it("refuses a call whose body isn't a job's start, running nothing", async () => {
    expect((await tidy("not json")).status).toBe(400);
    expect((await tidy("null")).status).toBe(400);
    expect((await tidy("7")).status).toBe(400);
    expect((await tidy(JSON.stringify({ startedBy: 7 }))).status).toBe(400);
    expect((await tidy(JSON.stringify({ marked: "yes" }))).status).toBe(400);
    expect((await tidy(JSON.stringify({ again: "yes" }))).status).toBe(400);
    expect(await query("SELECT count(*)::int AS n FROM import_runs")).toEqual([{ n: 0 }]);
  });

  it("refuses anyone without the secret", async () => {
    expect((await call("import-parliament", "Bearer guess")).status).toBe(401);
    expect(await query("SELECT count(*)::int AS n FROM import_runs")).toEqual([{ n: 0 }]);
  });
});
