// The folders that a check walking the checkout passes over: those
// `.gitignore` names (built, installed or local-only, such as `.next`,
// `node_modules` and `tmp`), with Git's own and `.claude`, whose worktrees
// are whole checkouts of other branches. Read from `.gitignore`, so a folder
// a new tool writes into the checkout is skipped once it's ignored.
//
// Plain JavaScript, as scripts run by Node import it.
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The names a `.gitignore`'s `text` ignores outright: each line that's a
 * plain name, ending in a slash or not, with or without a slash before it.
 * Patterns with wildcards, negations, and paths deeper than one folder are
 * left out. A file's name among them (`orca.yaml`) does no harm, as only
 * folders are looked up.
 */
export function ignoredNames(text) {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && !line.startsWith("!"))
    .map((line) => line.replace(/^\//, "").replace(/\/$/, ""))
    .filter((name) => /^[\w.-]+$/.test(name));
}

/** The folders a walk of the checkout skips, by name, at any depth. */
export const SKIP_DIRS = new Set([
  ".git",
  ".claude",
  // From the repo root, where every script and test runs. Not import.meta, as Playwright's loader compiles
  // this to CommonJS (tests/checkout.mjs).
  ...ignoredNames(readFileSync(join(process.cwd(), ".gitignore"), "utf8")),
]);
