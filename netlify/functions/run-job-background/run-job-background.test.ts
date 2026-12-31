import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { AGAIN_AFTER_MS, TRY_AGAIN } from "@/lib/import-runs";
import runJobBackground from "./run-job-background";

beforeEach(() => {
  vi.stubEnv("URL", "https://pauseai.uk");
  vi.stubEnv("CRON_SECRET", "s3cret");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

// A deploy preview's own address, where its button's start has it ask the site to run the job.
const PREVIEW = "https://deploy-preview-7--pauseaiuk.netlify.app";

/** Starts it with `body`, to ask the preview's site, sending `authorization`, or no such header when it's empty. */
const start = (body: object, authorization = "Bearer s3cret") =>
  runJobBackground(
    new Request(`${PREVIEW}/.netlify/functions/run-job-background`, {
      method: "POST",
      headers: authorization ? { authorization } : {},
      body: JSON.stringify({ site: PREVIEW, ...body }),
    }),
  );

/** The site answering each call to `job` with the next of `answers`, the last over and over. Returns the calls' bodies. */
function site(job: string, ...answers: object[]) {
  const calls: unknown[] = [];
  server.use(
    http.post(`${PREVIEW}/api/cron/${job}`, async ({ request }) => {
      expect(request.headers.get("authorization")).toBe("Bearer s3cret");
      calls.push(await request.json());
      return HttpResponse.json(answers[Math.min(calls.length, answers.length) - 1]);
    }),
  );
  return calls;
}

describe("the background function that runs every job", () => {
  it("asks the site to run the job once, as whoever started it, for a job a call does whole", async () => {
    const calls = site("import-luma", { events: 1 });
    await start({ job: "import-luma", startedBy: "nightly" });
    expect(calls).toEqual([{ startedBy: "nightly", marked: false, again: true }]);
  });

  it("asks again while the press survey has finds left to read, the job marked by the staff member only for the first call", async () => {
    const calls = site("import-press", { read: 10, left: 15 }, { read: 10, left: 5 }, { read: 5, left: 0 });
    await start({ job: "import-press", startedBy: "jo@pauseai.uk", marked: true });
    expect(calls).toEqual([
      { startedBy: "jo@pauseai.uk", marked: true, again: true },
      { startedBy: "jo@pauseai.uk", marked: false, again: true },
      { startedBy: "jo@pauseai.uk", marked: false, again: true },
    ]);
  });

  it("asks again while there's more to send, stopping when a call sends nothing", async () => {
    const calls = site("send-mailings", { sent: 7, left: 3 }, { sent: 0, left: 3 });
    await start({ job: "send-mailings", startedBy: "nightly" });
    expect(calls).toHaveLength(2);
  });

  it("runs a job tried again once more after each wait, longer each time, saying when no try comes after", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout"] });
    const calls = site("import-luma", TRY_AGAIN, TRY_AGAIN, { events: 1 });
    const started = Date.now();
    const going = start({ job: "import-luma", startedBy: "nightly" });
    await vi.runAllTimersAsync();
    await going;
    expect(calls).toEqual([
      { startedBy: "nightly", marked: false, again: true },
      { startedBy: "nightly", marked: false, again: true },
      { startedBy: "nightly", marked: false, again: true },
    ]);
    // The two waits, and no third, though the calls' own time limits run on the same clock.
    expect(Date.now() - started).toBeGreaterThanOrEqual(AGAIN_AFTER_MS[0] + AGAIN_AFTER_MS[1]);
    expect(Date.now() - started).toBeLessThan(AGAIN_AFTER_MS[0] + AGAIN_AFTER_MS[1] + AGAIN_AFTER_MS[2]);
  });

  it("tries no more than it has waits for, nor past its time", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setTimeout"] });
    const calls = site("import-luma", TRY_AGAIN);
    const going = start({ job: "import-luma", startedBy: "nightly" });
    await vi.runAllTimersAsync();
    await going;
    expect(calls.map((call) => (call as { again: boolean }).again)).toEqual([...AGAIN_AFTER_MS.map(() => true), false]);
    // Late in its time, no try comes after, however few it has had.
    const late = site("import-civicrm", { contacts: 0 });
    server.use(
      http.post(`${PREVIEW}/api/cron/import-civicrm`, async ({ request }) => {
        late.push(await request.json());
        vi.setSystemTime(Date.now() + 12 * 60_000 - AGAIN_AFTER_MS[0]);
        return HttpResponse.json({ contacts: 0 });
      }),
    );
    vi.setSystemTime(0);
    await start({ job: "import-civicrm", startedBy: "nightly" });
    expect(late).toEqual([{ startedBy: "nightly", marked: false, again: true }]);
  });

  it("stops short of Netlify's 15 minutes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const calls: unknown[] = [];
    server.use(
      http.post(`${PREVIEW}/api/cron/import-press`, () => {
        calls.push(1);
        vi.setSystemTime(Date.now() + 5 * 60_000);
        return HttpResponse.json({ read: 1, left: 900 });
      }),
    );
    await start({ job: "import-press", startedBy: "nightly" });
    expect(calls).toHaveLength(3);
  });

  it("asks the site at the address its start names, whatever address the function itself was called at", async () => {
    const calls: unknown[] = [];
    server.use(
      http.post("https://pauseai.uk/api/cron/import-luma", async ({ request }) => {
        calls.push(await request.json());
        return HttpResponse.json({ events: 1 });
      }),
      // March to Freeze AI's address serves no job's route: the proxy answers /api/cron there from its folder, a 404.
      http.post(`${ALLIANCE_ORIGIN}/api/cron/import-luma`, () => new HttpResponse("Not found", { status: 404 })),
    );
    await runJobBackground(
      new Request(`${ALLIANCE_ORIGIN}/.netlify/functions/run-job-background`, {
        method: "POST",
        headers: { authorization: "Bearer s3cret" },
        body: JSON.stringify({ job: "import-luma", org: 2, startedBy: "jo@pauseai.uk", site: "https://pauseai.uk" }),
      }),
    );
    expect(calls).toEqual([{ org: 2, startedBy: "jo@pauseai.uk", marked: false, again: true }]);
  });

  it("does nothing for a call without the secret, or with none set", async () => {
    const calls = site("import-luma", {});
    await start({ job: "import-luma", startedBy: "nightly" }, "Bearer guess");
    await start({ job: "import-luma", startedBy: "nightly" }, "");
    vi.stubEnv("CRON_SECRET", "");
    await start({ job: "import-luma", startedBy: "nightly" }, "Bearer ");
    expect(calls).toEqual([]);
  });

  it("fails loudly if the site does", async () => {
    server.use(http.post(`${PREVIEW}/api/cron/import-luma`, () => new HttpResponse("nope", { status: 500 })));
    await expect(start({ job: "import-luma", startedBy: "nightly" })).rejects.toThrow(
      "/api/cron/import-luma returned 500: nope",
    );
  });
});
