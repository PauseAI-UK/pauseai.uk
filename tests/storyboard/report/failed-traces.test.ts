import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestCase, TestResult, TestStep } from "@playwright/test/reporter";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import FailedTraces, { longestSteps, MOST_TRACES } from "./failed-traces.ts";

const step = (title: string, duration: number, steps: TestStep[] = [], line?: number) =>
  ({
    title,
    duration,
    steps,
    location: line ? { file: join(process.cwd(), "tests/storyboard/gallery.spec.ts"), line, column: 1 } : undefined,
  }) as unknown as TestStep;

describe("a failed flow's trace", () => {
  let dir = "";
  let printed: string[] = [];
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "failed-traces-"));
    writeFileSync(join(dir, "trace.zip"), "the trace");
    printed = [];
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const kept = () => join(dir, "kept");
  const reporter = () => new FailedTraces({}, kept(), (message) => printed.push(message));
  const flow = {
    title: "gallery: staff-mailings-events",
    location: { file: "/repo/tests/storyboard/gallery.spec.ts" },
    parent: { project: () => ({ name: "phone" }) },
  } as unknown as TestCase;
  const ended = (status: TestResult["status"], minute = 0, traced = true) =>
    ({
      status,
      startTime: new Date(Date.UTC(2026, 11, 15, 10, minute)),
      steps: [step("Click", 200), step("Evaluate", 190_000, [], 118)],
      attachments: traced ? [{ name: "trace", path: join(dir, "trace.zip") }] : [],
    }) as unknown as TestResult;

  it("is copied to a folder of its own, named by when and which flow, and what took longest is said", () => {
    reporter().onTestEnd(flow, ended("timedOut"));
    const name = "2026-12-15T10-00-00-000Z-phone-gallery-gallery-staff-mailings-events.zip";
    expect(readdirSync(kept())).toEqual([name]);
    expect(readFileSync(join(kept(), name), "utf8")).toBe("the trace");
    expect(printed).toEqual([
      [
        'Storyboard: "gallery: staff-mailings-events" failed. Its longest steps:',
        "  190.0s Evaluate (tests/storyboard/gallery.spec.ts:118)",
        "  0.2s Click",
        `  Its trace: npx playwright show-trace ${join(kept(), name)}`,
      ].join("\n"),
    ]);
  });

  it("isn't kept for a flow that passed or was skipped, nor named where there's none", () => {
    reporter().onTestEnd(flow, ended("passed"));
    reporter().onTestEnd(flow, ended("skipped"));
    expect(printed).toEqual([]);
    reporter().onTestEnd(flow, ended("failed", 0, false));
    expect(printed[0]).not.toContain("trace");
    expect(readdirSync(dir)).toEqual(["trace.zip"]);
  });

  it("stays while newer ones are few enough, and the oldest goes after that", () => {
    const traces = reporter();
    for (let minute = 0; minute <= MOST_TRACES; minute++) traces.onTestEnd(flow, ended("failed", minute));
    const names = readdirSync(kept()).sort();
    expect(names).toHaveLength(MOST_TRACES);
    expect(names[0]).toContain("T10-01-00");
  });

  it("names the steps inside a step, not the one around them", () => {
    const steps = [step("frame", 9_000, [step("Screenshot", 1_000), step("Wait", 8_000)]), step("Click", 2_000)];
    expect(longestSteps(steps)).toEqual(["8.0s Wait", "2.0s Click", "1.0s Screenshot"]);
  });
});
