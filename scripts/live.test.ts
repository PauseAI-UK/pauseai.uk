import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { describe as sayOf, ignoreCommand, parseArgs, standing } from "./live.mjs";

it("takes a PR or a commit, main with neither, and whether to wait", () => {
  expect(parseArgs([])).toEqual({ of: "origin/main", wait: false });
  expect(parseArgs(["--wait", "783"])).toEqual({ of: "783", wait: true });
  expect(parseArgs(["783", "784"])).toBeUndefined();
  expect(parseArgs(["--watch"])).toBeUndefined();
});

it("reads the command Netlify skips a build by from netlify.toml", () => {
  expect(ignoreCommand(readFileSync(join(import.meta.dirname, "../netlify.toml"), "utf8"))).toMatch(
    /CACHED_COMMIT_REF[^]*git diff --quiet[^]*docs/,
  );
  expect(() => ignoreCommand("[build]")).toThrow("no ignore command");
});

describe("standing", () => {
  // Main's commits are "1" to "5", each with those before it.
  const contains = (a: string, b: string) => a >= b;
  const deploy = (commit_ref: string, state = "ready", published_at: string | null = null) => ({
    commit_ref,
    state,
    published_at,
  });
  const older = [deploy("2", "ready", "2026-12-30T11:43:51.698Z"), deploy("1", "ready", "2026-12-30T11:39:38.975Z")];
  const stand = (commit: string, deploys = older, live = "2", skips = (_from: string, _to: string) => false) =>
    standing({ commit, deploys, live: { commit_ref: live }, contains, skips });

  it("is live once the site serves it or a later commit, since the first deploy that had it", () => {
    expect(stand("2")).toEqual({ state: "live", since: "2026-12-30T11:43:51.698Z" });
    expect(stand("1")).toEqual({ state: "live", since: "2026-12-30T11:39:38.975Z" });
  });

  it("isn't live after a rollback to before it, though it was", () => {
    expect(stand("2", older, "1").state).toBe("waiting");
  });

  it("waits for a deploy that hasn't started, is under way, or is built", () => {
    expect(stand("3").why).toBe("Netlify hasn't started its deploy");
    expect(stand("3", [deploy("3", "building"), ...older]).why).toBe("its deploy is under way");
    expect(stand("3", [deploy("3"), ...older]).why).toBe("it's built, and the site serves another deploy");
  });

  it("tells a skipped build from a failed one by what changed since the last that was built", () => {
    const skips = vi.fn(() => true);
    const deploys = [deploy("4", "error"), deploy("3", "error"), ...older];
    expect(stand("4", deploys, "2", skips)).toEqual({ state: "skipped" });
    expect(skips).toHaveBeenCalledWith("2", "4");
    expect(stand("4", deploys)).toEqual({ state: "failed" });
    expect(stand("4", [deploy("4", "error")], "2", skips)).toEqual({ state: "failed" });
  });
});

it("says how a commit stands", () => {
  expect(sayOf("abc", { state: "live", since: "2026-12-30T11:43:51.698Z" })).toBe(
    "abc is live, since 2026-12-30 11:43 UTC.",
  );
  expect(sayOf("abc", { state: "live" })).toBe("abc is live.");
  expect(sayOf("abc", { state: "skipped" })).toContain("skipped its build");
  expect(sayOf("abc", { state: "failed" })).toContain("its deploy failed");
  expect(sayOf("abc", { state: "waiting", why: "its deploy is under way" })).toBe(
    "abc isn't live yet: its deploy is under way.",
  );
});
