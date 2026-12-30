#!/usr/bin/env node
// Whether this checkout can run its checks, all of what it lacks said at
// once, each with how to get it: the packages package-lock.json says,
// Postgres's commands and Playwright's browsers. It's one of the gate's fast
// checks, and `npm run worktree` ends with it. Each of these, missing, fails
// as something else long after: a module that can't be found, or a hundred
// tests with no database.
//
//   node scripts/checkout-ready.mjs
import { execFileSync } from "node:child_process";
import { accessSync, constants, existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { testServerUrl } from "./fresh-database.mjs";

/**
 * The packages whose installed version isn't the lockfile's, from the two
 * files' `packages`, each as "path: installed, locked". A package the
 * lockfile has for another platform only is never installed, so it isn't
 * counted as missing. A pull or rebase that brings a new lockfile installs
 * nothing, so a checkout can go on running the old versions while CI runs
 * the new, and what fails looks like a flaky test. `npm ls` doesn't see it:
 * it checks package.json's ranges, which the old version still meets.
 *
 * @param {Record<string, { version?: string, optional?: boolean }>} locked
 * @param {Record<string, { version?: string }>} installed
 * @returns {string[]}
 */
export function behind(locked, installed) {
  return Object.entries(locked)
    .filter(([path]) => path.startsWith("node_modules/"))
    .filter(([path, entry]) => installed[path]?.version !== entry.version && !(entry.optional && !installed[path]))
    .map(
      ([path, entry]) =>
        `${path.slice("node_modules/".length)}: ${installed[path]?.version ?? "none"}, locked ${entry.version}`,
    );
}

/** npm's own record of what it installed in the checkout at `root`, by path, if it has installed anything. */
function installedIn(root) {
  const record = join(root, "node_modules/.package-lock.json");
  return existsSync(record) ? JSON.parse(readFileSync(record, "utf8")).packages : undefined;
}

/** The packages `behind` in the checkout at `root`. */
export function behindIn(root) {
  const installed = installedIn(root);
  if (!installed) return ["node_modules: none installed"];
  return behind(JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")).packages, installed);
}

/** The packages npm's record says are installed at `root` whose files have gone, which the versions don't show. */
export function emptied(root) {
  return Object.keys(installedIn(root) ?? {})
    .filter((path) => path.startsWith("node_modules/") && !existsSync(join(root, path, "package.json")))
    .map((path) => `${path.slice("node_modules/".length)}: installed, but its files have gone`);
}

/** Those of `commands` that no folder of `path` has to run. */
export function notOnPath(commands, path = process.env.PATH ?? "") {
  const runs = (file) => {
    try {
      accessSync(file, constants.X_OK);
      return true;
    } catch {
      return false;
    }
  };
  return commands.filter((command) => !path.split(delimiter).some((dir) => dir && runs(join(dir, command))));
}

/**
 * Postgres's commands the tests and the storyboard run: psql always, and
 * those that make and start the checkout's own server
 * (scripts/own-postgres.mjs), unless `named`, a server they're told to use.
 */
export function postgresCommands(named) {
  return ["psql", ...(named ? [] : ["initdb", "pg_ctl"])];
}

/**
 * The browsers that aren't there, by name, from what `playwright install
 * --dry-run` says: a line naming each, then where it's installed.
 */
export function browsersMissing(dryRun, exists = existsSync) {
  return [...dryRun.matchAll(/^(\S.*?) \(playwright .*\n\s+Install location:\s+(.+)$/gm)]
    .filter(([, , folder]) => !exists(folder.trim()))
    .map(([, name]) => name);
}

/** What the checkout at `root` lacks to run its checks, a paragraph for each kind of thing: none when it's ready. */
export function lacking(root) {
  const found = [];
  const packages = [...behindIn(root), ...emptied(root)];
  if (packages.length > 0) {
    const more = packages.length > 20 ? [`and ${packages.length - 20} more`] : [];
    found.push(
      ["The installed packages aren't package-lock.json's. Run npm ci.", ...packages.slice(0, 20), ...more].join("\n"),
    );
  }
  const named = Boolean(testServerUrl(process.env, join(root, ".env.local")) || process.env.PGHOST);
  const commands = notOnPath(postgresCommands(named));
  if (commands.length > 0)
    found.push(
      `Postgres's ${commands.join(", ")} can't be found, so no test with a database can run. Install Postgres and put its commands on the PATH (docs/development.md, "Postgres").`,
    );
  // Playwright's own list, so it needs the package.
  const playwright = join(root, "node_modules/playwright/cli.js");
  if (existsSync(playwright)) {
    const args = [playwright, "install", "--dry-run", "chromium", "firefox"];
    const browsers = browsersMissing(execFileSync(process.execPath, args, { cwd: root, encoding: "utf8" }));
    if (browsers.length > 0) found.push(`Playwright's ${browsers.join(", ")} isn't installed. Run npm run browsers.`);
  }
  return found;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const found = lacking(process.cwd());
  if (found.length > 0) {
    console.error(found.join("\n\n"));
    process.exit(1);
  }
  console.log("The checkout has what its checks need: its packages, Postgres's commands and Playwright's browsers.");
}
