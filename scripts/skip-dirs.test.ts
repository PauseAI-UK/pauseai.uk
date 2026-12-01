import { describe, expect, it } from "vitest";
import { ignoredNames, SKIP_DIRS } from "./skip-dirs.mjs";

describe("ignoredNames", () => {
  it("takes the plain names a .gitignore ignores, with or without slashes, and nothing else", () => {
    const text = [
      "# Node",
      "node_modules/",
      "/.vitest/",
      ".netlify",
      "*.swp",
      "!.env.example",
      "",
      "a/b/",
      "orca.yaml",
    ];
    expect(ignoredNames(text.join("\n"))).toEqual(["node_modules", ".vitest", ".netlify", "orca.yaml"]);
  });
});

describe("SKIP_DIRS", () => {
  it("skips Git's folder, agents' worktrees, and what's built, installed or local", () => {
    for (const name of [".git", ".claude", ".next", ".next-serve", ".netlify", "node_modules", "tmp", "coverage"])
      expect(SKIP_DIRS.has(name), name).toBe(true);
    expect(SKIP_DIRS.has("lib")).toBe(false);
  });
});
