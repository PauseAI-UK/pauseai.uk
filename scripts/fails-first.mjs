#!/usr/bin/env node
// Runs a test against the code as it was before a fix, to see it fail there
// (AGENTS.md, "A bug is reproduced before it's fixed"):
//
//   npm run fails-first -- <test file> [-t <pattern>] [--base <ref>]
//
// The test is the working tree's, committed or not, and the code is
// `--base`'s: by default the branch's last push, or where it left
// origin/main if it's never been pushed. They meet in a scratch checkout
// under tmp/, with that version's own packages, so the working tree is never
// touched, and other work in it can go on. It exits 0 when the test fails
// there, as it should, and 1 when it passes or doesn't run.
//
// Only the test file is taken from the working tree. One that imports what
// the base doesn't have can't run there, which it says: that shows nothing
// about the bug.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serverEnv } from "./fresh-database.mjs";

/** What the command line asks for, or undefined when it's not one this takes. */
export function parseArgs(args) {
  const asked = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-t" || arg === "--base") {
      if (!args[++i]) return undefined;
      asked[arg === "-t" ? "pattern" : "base"] = args[i];
    } else if (arg.startsWith("-") || asked.file) return undefined;
    else asked.file = arg;
  }
  return asked.file ? asked : undefined;
}

/**
 * What a run of the test on the base shows, from Vitest's JSON report:
 * whether it failed first, and the words to say so. A file that couldn't
 * load ran no test, so shows nothing.
 */
export function verdict(report, base) {
  const tests = report.testResults.flatMap((file) => file.assertionResults);
  const named = (status) => tests.filter((test) => test.status === status).map((test) => `  ${test.fullName}`);
  const failed = named("failed");
  const passed = named("passed");
  if (failed.length === 0 && passed.length === 0) {
    const why = report.testResults.map((file) => file.message).find(Boolean);
    return {
      ok: false,
      words: `No test ran on ${base}, so this shows nothing.${why ? ` It says: ${why.trim().split("\n")[0]}` : " Does the pattern match one?"}`,
    };
  }
  const lines = [];
  if (passed.length > 10) passed.splice(10, Infinity, `  and ${passed.length - 10} more`);
  if (failed.length > 0) lines.push(`Fails on ${base}, as it should:`, ...failed);
  if (passed.length > 0) lines.push(`Passes on ${base}, so doesn't show the bug:`, ...passed);
  return { ok: failed.length > 0, words: lines.join("\n") };
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** The branch's last push, or where it left origin/main if it's never been pushed. */
function lastPush() {
  const branch = git("branch", "--show-current");
  try {
    return git("rev-parse", "--verify", `refs/remotes/origin/${branch}`);
  } catch {
    return git("merge-base", "origin/main", "HEAD");
  }
}

function main(args) {
  const asked = parseArgs(args);
  if (!asked) {
    console.error("Usage: npm run fails-first -- <test file> [-t <pattern>] [--base <ref>]");
    process.exit(2);
  }
  const root = git("rev-parse", "--show-toplevel");
  const file = relative(root, resolve(asked.file));
  if (!existsSync(join(root, file))) throw new Error(`There's no ${asked.file}.`);
  const commit = git("rev-parse", "--verify", `${asked.base ?? lastPush()}^{commit}`);
  const base = git("log", "-1", "--format=%h (%s)", commit);
  // This checkout's Postgres, which the scratch one would otherwise start one of its own beside.
  const env = { ...process.env, ...serverEnv() };

  const dir = join(root, "tmp", `fails-first-${process.pid}`);
  process.on("exit", () => {
    spawnSync("git", ["worktree", "remove", "--force", dir], { cwd: root });
    rmSync(dir, { recursive: true, force: true });
  });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));

  console.log(`Running ${file} on ${base}…`);
  execFileSync("git", ["worktree", "add", "--quiet", "--detach", dir, commit], { cwd: root, stdio: "inherit" });
  execFileSync("npm", ["ci", "--prefer-offline", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: dir });
  mkdirSync(dirname(join(dir, file)), { recursive: true });
  copyFileSync(join(root, file), join(dir, file));

  const report = join(dir, "tmp", "fails-first.json");
  const pattern = asked.pattern ? ["-t", asked.pattern] : [];
  spawnSync(
    join(dir, "node_modules/.bin/vitest"),
    ["run", file, ...pattern, "--reporter=default", "--reporter=json", `--outputFile.json=${report}`],
    { cwd: dir, env, stdio: "inherit" },
  );
  if (!existsSync(report)) throw new Error("Vitest gave no report: its output above says why.");
  const { ok, words } = verdict(JSON.parse(readFileSync(report, "utf8")), base);
  console.log(`\n${words}`);
  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
