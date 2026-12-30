import { describe, expect, it } from "vitest";
import { parseArgs, verdict } from "./fails-first.mjs";

it("takes a test file, and with it a pattern and a base", () => {
  expect(parseArgs(["lib/a.test.ts"])).toEqual({ file: "lib/a.test.ts" });
  expect(parseArgs(["-t", "a bug", "lib/a.test.ts", "--base", "HEAD~2"])).toEqual({
    file: "lib/a.test.ts",
    pattern: "a bug",
    base: "HEAD~2",
  });
  for (const args of [[], ["-t"], ["a.test.ts", "--base"], ["a.test.ts", "b.test.ts"], ["a.test.ts", "--watch"]])
    expect(parseArgs(args)).toBeUndefined();
});

describe("verdict", () => {
  const report = (tests: Record<string, string>, message = "") => ({
    testResults: [
      { message, assertionResults: Object.entries(tests).map(([fullName, status]) => ({ fullName, status })) },
    ],
  });

  it("says which tests fail on the base, and which pass there and so show nothing", () => {
    expect(verdict(report({ "finds it": "failed", "still works": "passed", other: "skipped" }), "abc")).toEqual({
      ok: true,
      words: "Fails on abc, as it should:\n  finds it\nPasses on abc, so doesn't show the bug:\n  still works",
    });
    const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`test ${i}`, "passed"]));
    expect(verdict(report(many), "abc").words).toMatch(/test 9\n {2}and 2 more$/);
    expect(verdict(report({ "finds it": "passed" }), "abc")).toEqual({
      ok: false,
      words: "Passes on abc, so doesn't show the bug:\n  finds it",
    });
  });

  it("never takes a file that couldn't load, or a pattern that matched nothing, for a failure", () => {
    expect(verdict(report({}, "Cannot find module './new'\n at x"), "abc")).toEqual({
      ok: false,
      words: "No test ran on abc, so this shows nothing. It says: Cannot find module './new'",
    });
    expect(verdict(report({ "finds it": "skipped" }), "abc")).toEqual({
      ok: false,
      words: "No test ran on abc, so this shows nothing. Does the pattern match one?",
    });
  });
});
