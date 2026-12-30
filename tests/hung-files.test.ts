import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TestCase, TestModule, Vitest } from "vitest/node";
import { QUIET_LIMIT_MS, HungFiles, hungMessage } from "./hung-files.mts";
import { TEST_LIMIT_MS } from "./limits.mts";

const testFile = (file: string, project = "browser (chromium)") =>
  ({ relativeModuleId: file, project: { name: project } }) as unknown as TestModule;
const vitest = {} as Vitest;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** A reporter with a limit of a minute, and what it printed and stopped. */
function watching() {
  const printed: string[] = [];
  const stopped: Vitest[] = [];
  const reporter = new HungFiles(
    60_000,
    (run) => stopped.push(run),
    (message) => printed.push(message),
  );
  reporter.onInit(vitest);
  return { reporter, printed, stopped };
}

describe("HungFiles", () => {
  it("stops the run at a file none of whose tests has finished within the limit, naming it", () => {
    const { reporter, printed, stopped } = watching();
    reporter.onTestModuleStart(testFile("components/Stuck.browser.test.tsx"));
    vi.advanceTimersByTime(59_000);
    expect(stopped).toEqual([]);
    vi.advanceTimersByTime(1_000);
    expect(stopped).toEqual([vitest]);
    expect(printed).toEqual([hungMessage("browser (chromium)", "components/Stuck.browser.test.tsx", 60_000)]);
    expect(printed[0]).toContain(
      "✗ components/Stuck.browser.test.tsx (browser (chromium)) has had no test finish for a minute, so the run is stopped.",
    );
  });

  it("leaves alone a file that finishes, and the files beside the one that doesn't", () => {
    const { reporter, printed, stopped } = watching();
    const quick = testFile("lib/quick.test.ts", "node");
    const stuck = testFile("lib/stuck.test.ts", "node");
    const late = testFile("lib/late.test.ts", "node");
    reporter.onTestModuleStart(quick);
    reporter.onTestModuleStart(stuck);
    vi.advanceTimersByTime(30_000);
    reporter.onTestModuleEnd(quick);
    reporter.onTestModuleStart(late);
    vi.advanceTimersByTime(5 * 60_000);
    expect(stopped).toHaveLength(1);
    expect(printed).toHaveLength(1);
    expect(printed[0]).toContain("lib/stuck.test.ts (node)");
  });

  it("leaves alone a file that takes longer than the limit while its tests go on finishing, till they stop", () => {
    const { reporter, printed, stopped } = watching();
    const long = testFile("components/Long.browser.test.tsx");
    reporter.onTestModuleStart(long);
    for (let test = 0; test < 10; test++) {
      vi.advanceTimersByTime(50_000);
      reporter.onTestCaseResult({ module: long } as TestCase);
    }
    expect(stopped).toEqual([]);
    vi.advanceTimersByTime(60_000);
    expect(stopped).toEqual([vitest]);
    expect(printed).toHaveLength(1);
  });

  it("doesn't start watching a file again for a test told of after it ended", () => {
    const { reporter, stopped } = watching();
    const done = testFile("lib/done.test.ts", "node");
    reporter.onTestModuleStart(done);
    reporter.onTestModuleEnd(done);
    reporter.onTestCaseResult({ module: done } as TestCase);
    vi.advanceTimersByTime(5 * 60_000);
    expect(stopped).toEqual([]);
  });

  it("stops watching when the run ends", () => {
    const { reporter, stopped } = watching();
    reporter.onTestModuleStart(testFile("lib/cancelled.test.ts", "node"));
    reporter.onTestRunEnd();
    vi.advanceTimersByTime(5 * 60_000);
    expect(stopped).toEqual([]);
  });

  it("gives a file five minutes unless told otherwise, longer than a test has, and says so", () => {
    expect(QUIET_LIMIT_MS).toBe(300_000);
    expect(QUIET_LIMIT_MS).toBeGreaterThan(TEST_LIMIT_MS);
    expect(hungMessage("node", "lib/a.test.ts", QUIET_LIMIT_MS)).toContain("has had no test finish for 5 minutes");
  });
});
