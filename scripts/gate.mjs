#!/usr/bin/env node
// The CI gate, as one command (AGENTS.md, "The CI gate"):
//
//   npm run gate                      # the fast checks, then everything CI runs
//   npm run gate -- --fast            # the fast checks alone
//   npm run gate -- --no-storyboard   # everything but the storyboard
//   npm run gate -- --only test       # one group or more: checks, test, flows
//
// The fast checks look at the files changed since this branch left
// origin/main, committed or not, and untracked ones: Prettier formats them,
// then the types, ESLint and Stylelint check them, and new migrations are
// checked to come after main's (scripts/migration-order.mjs). If one fails, the gate
// stops there. Then what .github/workflows/ci.yml runs, in parallel lanes as
// CI's jobs are: the types then the storyboard (both write .next), the tests with coverage then their query costs
// (scripts/query-costs.mjs), the linters and the
// placeholder check one after another, and the backup Worker's package. On a
// machine with few cores or already busy, the storyboard waits for the rest
// instead (busyReason). Not
// `next build`: the storyboard builds the site. Nothing is fetched;
// origin/main is as last fetched. `npm test` and the storyboard use the
// checkout's own Postgres, and the backup Worker's tests one of the gate's
// own (scripts/own-postgres.mjs).
//
// The storyboard is the review (`npm run storyboard`), where CI runs the
// flows without pictures: it runs the flows the branch's change can reach,
// with pictures, so the gate and the review are one run, as CI on a pull
// request runs those flows too.
//
// Every command has a time limit and a log in tmp/gate/, emptied each run.
// While they run, a line a minute says which are still going and how long
// each one's log has been quiet. At the end, a table of each command's exit
// code (124 for one stopped at its limit), the end of each failed one's log,
// and the gate's own exit code: 1 if any failed.
//
// How each command stands is also in tmp/gate/status.json, for anything
// outside the gate that wants to show it, such as a terminal's status line
// (docs/testing.md, "The gate's status").
import { execFileSync, spawn } from "node:child_process";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { availableParallelism, constants, loadavg } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { testServerUrl } from "./fresh-database.mjs";
import { postgresDir, startPostgres, stopPostgres, sweepPostgres } from "./own-postgres.mjs";

export const LOG_DIR = "tmp/gate";
const MINUTE = 60_000;
/** Files ESLint checks. */
const SCRIPT = /\.[cm]?[jt]sx?$/;

/** The groups of commands the status shows, and `--only` picks from (`groupOf`). */
export const GROUPS = ["checks", "test", "flows"];

/** @param {string[]} args */
export function parseArgs(args) {
  /** @type {{ fast: boolean, storyboard: boolean, only?: string[] }} */
  const options = { fast: false, storyboard: true };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--fast") options.fast = true;
    else if (arg === "--no-storyboard") options.storyboard = false;
    else if (arg === "--only") {
      options.only = (args[++i] ?? "").split(",");
      const unknown = options.only.filter((group) => !GROUPS.includes(group));
      if (unknown.length) throw new Error(`--only takes ${GROUPS.join(", ")}, not "${unknown.join(",")}"`);
    } else {
      throw new Error(
        `Unknown option ${arg}. Usage: npm run gate [-- --fast] [--no-storyboard] [--only ${GROUPS.join(",")}]`,
      );
    }
  }
  // `--fast` runs only checks, and `--no-storyboard` leaves out flows.
  const runnable = options.only?.filter(
    (group) => (!options.fast || group === "checks") && (options.storyboard || group !== "flows"),
  );
  if (runnable?.length === 0)
    throw new Error(`Nothing to run: --only ${options.only.join(",")} with ${args.join(" ")}`);
  return options;
}

/**
 * The changed files that still exist, once each, from the output of
 * `git diff --name-only` and `git ls-files --others`.
 */
export function changedFiles(outputs, exists = existsSync) {
  const files = outputs.flatMap((output) => output.split("\n")).filter((file) => file && exists(file));
  return [...new Set(files)].sort();
}

/**
 * A command the gate runs: `id` names its log, `minutes` is its limit,
 * `required` skips the rest of its lane when it fails, `needs` names a step
 * it's skipped without, whatever lane or phase that's in, and `skip` says why
 * it isn't run at all. `postgres` marks one whose tests make databases, to
 * run on the gate's own Postgres, and `env` is what it adds to the
 * environment (`withEnv`).
 *
 * @typedef {{ id: string, label: string, command: string, args: string[], minutes: number, cwd?: string, required?: boolean, needs?: string, skip?: string, postgres?: boolean, env?: Record<string, string> }} Step
 */

/** @returns {Step} */
const npx = (id, label, args, minutes, skip) => ({ id, label, command: "npx", args, minutes, skip });
/** @returns {Step} */
const npm = (id, args, minutes, extra = {}) => ({
  id,
  label: `${extra.cwd ? `(${extra.cwd}) ` : ""}npm ${args.join(" ")}`,
  command: "npm",
  args,
  minutes,
  ...extra,
});

/**
 * The fast checks on `files`, as phases run one after another, each a list
 * of lanes run at once: Prettier first, as it rewrites what the others read.
 *
 * @param {string[]} files
 * @returns {Step[][][]}
 */
export function fastPlan(files) {
  const scripts = files.filter((file) => SCRIPT.test(file));
  const css = files.filter((file) => file.endsWith(".css"));
  return [
    [
      [
        npx(
          "prettier",
          "npx prettier --write <changed files>",
          ["prettier", "--write", "--ignore-unknown", ...files],
          3,
          files.length ? undefined : "no changed files",
        ),
      ],
    ],
    [
      // With `next typegen` first, so route types a build left for routes since dropped are written afresh.
      [npm("tsc", ["run", "typecheck"], 5)],
      [
        npx(
          "eslint",
          "npx eslint <changed scripts>",
          ["eslint", "--max-warnings", "0", "--no-warn-ignored", ...scripts],
          5,
          scripts.length ? undefined : "no changed scripts",
        ),
      ],
      [
        npx(
          "stylelint",
          "npx stylelint <changed CSS>",
          ["stylelint", "--allow-empty-input", ...css],
          3,
          css.length ? undefined : "no changed CSS",
        ),
      ],
      [
        {
          id: "migration-order",
          label: "node scripts/migration-order.mjs --open-prs",
          command: "node",
          args: ["scripts/migration-order.mjs", "--open-prs"],
          minutes: 1,
        },
      ],
      [
        {
          id: "packages",
          label: "node scripts/packages-installed.mjs",
          command: "node",
          args: ["scripts/packages-installed.mjs"],
          minutes: 1,
        },
      ],
    ],
  ];
}

/**
 * The files that decide how a frame is pictured, rather than what it
 * shows: a change to one runs the determinism check (DETERMINISM).
 */
export const PICTURING = [
  "playwright.config.ts",
  "tests/storyboard/frame.ts",
  "tests/storyboard/gallery.spec.ts",
  "scripts/storyboard-determinism.mjs",
];

/** The fewest cores on which the storyboard runs beside the tests and linters. */
export const CORES_FOR_ALL_AT_ONCE = 16;

/**
 * Why the storyboard should wait for the tests and linters, or undefined if
 * it can run beside them: a machine with few cores, or one already busy
 * (the last minute's load average over half its cores). The storyboard,
 * tests and linters at once can take the load to several times the cores,
 * and then each passes its limit on checks that pass alone.
 */
export function busyReason(load = loadavg()[0], cores = availableParallelism()) {
  if (cores < CORES_FOR_ALL_AT_ONCE) return `only ${cores} cores`;
  if (load > cores / 2) return `the load is already ${Math.round(load)} on ${cores} cores`;
  return undefined;
}

/**
 * What CI runs, as lanes run at once; and, after the storyboard, when
 * `files` (those changed) include one of PICTURING, the check that no
 * gallery frame depends on where it's drawn
 * (scripts/storyboard-determinism.mjs). CI doesn't run that: it takes no
 * pictures. The storyboard needs the types to pass. On a `busy` machine
 * (`busyReason`) it's a phase of its own, after the rest.
 *
 * @param {{ storyboard: boolean, busy?: boolean }} options
 * @param {string[]} [files]
 * @returns {Step[][][]}
 */
export function slowPlan({ storyboard, busy = false }, files = []) {
  const picturing = files.some((file) => PICTURING.includes(file));
  const flows = storyboard
    ? [
        { ...npm("storyboard", ["run", "storyboard", "--", "--no-open"], 30), needs: "typecheck" },
        ...(picturing ? [{ ...npm("determinism", ["run", "storyboard:determinism"], 20), needs: "typecheck" }] : []),
      ]
    : [];
  return [
    [
      [npm("typecheck", ["run", "typecheck"], 5), ...(busy ? [] : flows)],
      [npm("test", ["test"], 15), npm("query-costs", ["run", "query-costs"], 10)],
      [
        npm("lint", ["run", "lint"], 5),
        npm("lint-css", ["run", "lint:css"], 3),
        npm("lint-unused", ["run", "lint:unused"], 5),
        npm("format-check", ["run", "format:check"], 3),
        npm("placeholders", ["run", "placeholders"], 1),
      ],
      [
        npm("backup-install", ["ci", "--no-audit", "--no-fund"], 5, { cwd: "backup", required: true }),
        npm("backup-test", ["test"], 10, { cwd: "backup", postgres: true }),
        npm("backup-typecheck", ["run", "typecheck"], 3, { cwd: "backup" }),
      ],
    ],
    ...(busy && flows.length ? [[flows]] : []),
  ];
}

/**
 * `phases` with `env` added to each step marked `postgres`.
 *
 * @param {Step[][][]} phases
 * @param {Record<string, string>} env
 * @returns {Step[][][]}
 */
export function withEnv(phases, env) {
  return phases.map((lanes) => lanes.map((lane) => lane.map((step) => (step.postgres ? { ...step, env } : step))));
}

/** @param {number} ms */
export function formatDuration(ms) {
  const seconds = Math.round(ms / 1000);
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m${String(seconds % 60).padStart(2, "0")}s`;
}

/**
 * @typedef {{ step: Step, code: number | null, ms: number, log?: string, note?: string }} Result
 * `code` is null for a step that didn't run, and `note` says why.
 */

/** The table of results the gate ends with. @param {Result[]} results */
export function formatTable(results) {
  const rows = [
    ["Command", "Exit", "Time", "Log"],
    ...results.map(({ step, code, ms, log, note }) => [
      step.label,
      code === null ? "-" : String(code),
      code === null ? "-" : formatDuration(ms),
      [log, note].filter(Boolean).join(", "),
    ]),
  ];
  const widths = rows[0].map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  return rows
    .map((row) =>
      row
        .map((cell, column) => cell.padEnd(widths[column]))
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}

/**
 * What the table says of a command stopped at its limit of `minutes`: with
 * more running than the machine has cores (the last minute's load average),
 * that it may be the load, as a check that takes a minute alone can pass a
 * five-minute limit on a machine that busy.
 */
export function limitNote(minutes, load = loadavg()[0], cores = availableParallelism()) {
  const note = `stopped at its limit of ${minutes}m`;
  return load > cores ? `${note} with the load at ${Math.round(load)} on ${cores} cores, so perhaps from that` : note;
}

/**
 * What to say beside a failed typecheck's log (`log`, its text) when every
 * error is in files a build or `next dev` generated (`.next/`,
 * `.next-serve/`): left from code since changed, they're stale, not the
 * branch's. Undefined otherwise.
 *
 * @param {string} log
 */
export function staleTypesHint(log) {
  const files = [...log.matchAll(/^(\S[^(\n]*)\(\d+,\d+\): error/gm)].map((match) => match[1]);
  const generated = [...new Set(files.map((file) => /^(\.next[^/]*\/(?:dev\/)?types)\//.exec(file)?.[1]))];
  if (!files.length || generated.includes(undefined)) return undefined;
  return `Every error is in types a build or \`next dev\` left (${generated.join(", ")}), for code since changed. Remove ${generated.length === 1 ? "that folder" : "those folders"} and run the gate again.`;
}

/**
 * The PID of another gate running in this checkout, from its status `file`,
 * if one is: it hasn't said it ended, and its process is still there. Two in
 * one checkout empty each other's logs.
 */
export function runningGate(file = join(LOG_DIR, "status.json"), alive = processAlive) {
  try {
    const { pid, ended } = JSON.parse(readFileSync(file, "utf8"));
    return !ended && pid !== process.pid && alive(pid) ? pid : undefined;
  } catch {
    return undefined;
  }
}

/** Whether a process `pid` is running. @param {number} pid */
function processAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it's there, but someone else's.
    return error.code === "EPERM";
  }
}

/** The last `count` lines of a file. */
export function tail(file, count) {
  return readFileSync(file, "utf8").trimEnd().split("\n").slice(-count).join("\n");
}

/** The commands running now, for the heartbeat and to stop on Ctrl-C. */
const running = new Map();

/** Stops a command's process group, and kills it if it hasn't gone in ten seconds. */
function stop(child) {
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    return;
  }
  setTimeout(() => {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      // Gone already.
    }
  }, 10_000).unref();
}

/**
 * How a group of commands stands, from how each of them does: failed if one
 * has; else running while any is, or while some are done and others wait
 * their turn; passed once all have, or were skipped; waiting if none has
 * started.
 *
 * @param {State[]} states
 * @returns {"waiting" | "running" | "passed" | "failed"}
 */
export function groupState(states) {
  if (states.includes("failed")) return "failed";
  if (states.every((state) => state === "waiting")) return "waiting";
  if (states.every((state) => state === "passed" || state === "skipped")) return "passed";
  return "running";
}

/**
 * The group a command is in: the two long ones each their own, and the
 * rest, quick, together. The gate's storyboard is "flows": it checks that
 * the flows the branch's change reaches work, through the review
 * (`npm run storyboard`), and with it the determinism check, which runs the
 * gallery's flows again.
 *
 * @param {string} id
 */
const groupOf = (id) =>
  id === "storyboard" || id === "determinism" ? "flows" : id === "test" || id === "query-costs" ? "test" : "checks";

/**
 * `phases` with only the steps in `groups`, leaving out the lanes and
 * phases that empties. A lane's required step goes too when its group isn't
 * picked: `--only flows` runs the storyboard without the types first.
 *
 * @param {Step[][][]} phases
 * @param {string[]} groups
 * @returns {Step[][][]}
 */
export function onlyGroups(phases, groups) {
  return phases
    .map((lanes) =>
      lanes.map((lane) => lane.filter((step) => groups.includes(groupOf(step.id)))).filter((lane) => lane.length),
    )
    .filter((lanes) => lanes.length);
}

/**
 * How each step stood in the last gate's `file`, to keep beside a run of
 * only some groups: nothing unless that gate ended, on `commit`.
 *
 * @param {string} commit
 * @returns {Record<string, State>}
 */
export function keptStates(commit, file = join(LOG_DIR, "status.json")) {
  try {
    const last = JSON.parse(readFileSync(file, "utf8"));
    return last.ended && last.commit === commit ? last.steps : {};
  } catch {
    return {};
  }
}

/**
 * Keeps `file` saying how each of `steps` stands, and each group of them
 * (`groups`: checks, test and flows, those the gate is running or has
 * `kept`): every step waiting to begin with, then as `set` is told, and
 * `ended` once `end` is called. `kept` is how other steps stood in the last
 * gate on the same commit (`keptStates`), when this one runs only some
 * groups. `commit` is the one the gate started on, so a reader can tell
 * whether its result is of the code as it is now. `pid` is the gate's
 * process, so a reader can tell a gate that was killed, which never says it
 * ended, from one still going.
 *
 * @param {Step[]} steps
 * @param {string} commit
 * @param {Record<string, State>} [kept]
 */
export function statusWriter(steps, commit, file = join(LOG_DIR, "status.json"), kept = {}) {
  const startedAt = new Date().toISOString();
  /** @type {Record<string, State>} */
  const states = { ...kept, ...Object.fromEntries(steps.map((step) => [step.id, "waiting"])) };
  let ended = false;
  // Written beside the file and moved over it, so a reader never sees half of one.
  const write = () => {
    const ids = Object.keys(states);
    const groups = {};
    for (const group of new Set(ids.map(groupOf))) {
      groups[group] = groupState(ids.filter((id) => groupOf(id) === group).map((id) => states[id]));
    }
    const status = {
      pid: process.pid,
      commit,
      startedAt,
      updatedAt: new Date().toISOString(),
      ended,
      groups,
      steps: states,
    };
    writeFileSync(`${file}.${process.pid}`, `${JSON.stringify(status)}\n`);
    renameSync(`${file}.${process.pid}`, file);
  };
  write();
  return {
    /** @param {Step} step @param {State} state */
    set(step, state) {
      states[step.id] = state;
      write();
    },
    end() {
      ended = true;
      write();
    },
  };
}

/**
 * Runs one step, its output to its log in `logDir`, in a process group of its
 * own so all it starts is stopped with it at its limit. `changed` is told as
 * it starts running, and how it ends: passed, failed or skipped.
 *
 * @param {Step} step
 * @returns {Promise<Result>}
 */
export function runStep(step, logDir = LOG_DIR, report = () => {}, changed = () => {}) {
  if (step.skip) {
    changed(step, "skipped");
    return Promise.resolve({ step, code: null, ms: 0, note: step.skip });
  }
  const log = join(logDir, `${step.id}.log`);
  const out = openSync(log, "w");
  const started = Date.now();
  report(`▶ ${step.label} (${log}, limit ${step.minutes}m)`);
  const child = spawn(step.command, step.args, {
    cwd: step.cwd,
    env: { ...process.env, ...step.env },
    stdio: ["ignore", out, out],
    detached: true,
  });
  closeSync(out);
  running.set(child, { step, log, started });
  changed(step, "running");
  return new Promise((resolve) => {
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stop(child);
    }, step.minutes * MINUTE);
    const finish = (code, note) => {
      clearTimeout(timer);
      running.delete(child);
      const ms = Date.now() - started;
      report(`${code === 0 ? "✓" : "✗"} ${step.label}: ${code}${note ? `, ${note}` : ""}, ${formatDuration(ms)}`);
      changed(step, code === 0 ? "passed" : "failed");
      resolve({ step, code, ms, log, note });
    };
    child.on("error", (error) => finish(127, error.message));
    child.on("exit", (code, signal) => {
      if (timedOut) finish(124, limitNote(step.minutes));
      else finish(code ?? 128 + constants.signals[signal]);
    });
  });
}

/**
 * Runs each phase's lanes at once, each lane's steps one after another, the
 * phases in turn. A lane stops at a failed required step, the rest of it
 * marked as skipped, and a step whose `needs` ran and failed is skipped too.
 * One whose `needs` isn't in the plan, as `--only` left it out, runs.
 *
 * @param {Step[][][]} phases
 * @returns {Promise<Result[]>}
 */
export async function runPlan(phases, logDir = LOG_DIR, report = () => {}, changed = () => {}) {
  const results = [];
  /** The label of each step that failed, by its id. */
  const failures = new Map();
  for (const lanes of phases) {
    const done = await Promise.all(
      lanes.map(async (lane) => {
        const laneResults = [];
        let failed;
        for (const step of lane) {
          const blocked = failed ?? (step.needs ? failures.get(step.needs) : undefined);
          if (blocked) {
            changed(step, "skipped");
            laneResults.push({ step, code: null, ms: 0, note: `skipped: ${blocked} failed` });
            continue;
          }
          const result = await runStep(step, logDir, report, changed);
          if (result.code !== 0) failures.set(step.id, step.label);
          laneResults.push(result);
          if (step.required && result.code !== 0) failed = step.label;
        }
        return laneResults;
      }),
    );
    results.push(...done.flat());
  }
  return results;
}

/** Whether every step that ran passed. @param {Result[]} results */
export function passed(results) {
  return results.every(({ code }) => code === null || code === 0);
}

/** A line naming each command still running, how long it's taken and how long its log has been quiet. */
function heartbeat() {
  const now = Date.now();
  const lines = [...running.values()].map(({ step, log, started }) => {
    // A log something else removed has been quiet since its command started.
    const quiet = now - (statSync(log, { throwIfNoEntry: false })?.mtimeMs ?? started);
    return `${step.label} ${formatDuration(now - started)}${quiet >= 2 * MINUTE ? ` (log quiet ${formatDuration(quiet)})` : ""}`;
  });
  if (lines.length) console.log(`… still running: ${lines.join("; ")}`);
}

async function main(args) {
  const options = parseArgs(args);
  const git = (...gitArgs) => execFileSync("git", gitArgs, { encoding: "utf8" });
  const base = git("merge-base", "origin/main", "HEAD").trim();
  const files = changedFiles([git("diff", "--name-only", base), git("ls-files", "--others", "--exclude-standard")]);
  const commit = git("rev-parse", "HEAD").trim();
  const other = runningGate();
  if (other)
    throw new Error(
      `Another gate is running in this checkout (PID ${other}). Wait for it or stop it, or if that process isn't a gate, remove ${join(LOG_DIR, "status.json")}.`,
    );
  const kept = options.only ? keptStates(commit) : {};
  // The logs of the steps kept stay with them.
  if (!Object.keys(kept).length) rmSync(LOG_DIR, { recursive: true, force: true });
  mkdirSync(LOG_DIR, { recursive: true });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      for (const child of running.keys()) stop(child);
      process.exit(130);
    });
  }
  const beat = setInterval(heartbeat, MINUTE);

  const pick = (phases) => (options.only ? onlyGroups(phases, options.only) : phases);
  const fast = pick(fastPlan(files));
  // Measured before the gate adds to it.
  const busy = busyReason();
  let slow = pick(options.fast ? [] : slowPlan({ ...options, busy: Boolean(busy) }, files));
  if (busy && slow.flat(2).some((step) => step.id === "storyboard"))
    console.log(`Gate: the storyboard runs after the tests and linters, as ${busy}.`);
  const status = statusWriter([...fast, ...slow].flat(2), commit, undefined, kept);

  if (options.only) console.log(`Gate: only ${options.only.join(", ")}`);
  if (fast.length) console.log(`Gate: the fast checks, on ${files.length} files changed since origin/main`);
  const results = await runPlan(fast, LOG_DIR, console.log, status.set);
  if (!options.fast && passed(results)) {
    console.log(`\nGate: what CI runs${options.storyboard ? "" : ", but the storyboard"}`);
    slow = withPostgres(slow);
    results.push(...(await runPlan(slow, LOG_DIR, console.log, status.set)));
  } else if (!options.fast) {
    console.log("\nGate: a fast check failed, so the rest didn't run.");
  }
  clearInterval(beat);
  status.end();

  for (const { step, code, log } of results) {
    if (code === null || code === 0) continue;
    console.log(`\n✗ ${step.label}, the end of ${log}:\n${tail(log, 30)}`);
    const hint = step.id === "tsc" || step.id === "typecheck" ? staleTypesHint(readFileSync(log, "utf8")) : undefined;
    if (hint) console.log(hint);
  }
  console.log(`\n${formatTable(results)}\n`);
  const ok = passed(results);
  console.log(ok ? "Gate passed." : "Gate failed.");
  process.exit(ok ? 0 : 1);
}

/**
 * `phases` with the steps marked `postgres` pointed at a server of this
 * gate's own, started now and stopped as the gate exits; or as they are,
 * saying why, when TEST_DATABASE_URL names a server (it comes before the PG*
 * variables) or the server won't start.
 *
 * @param {Step[][][]} phases
 */
function withPostgres(phases) {
  if (!phases.flat(2).some((step) => step.postgres)) return phases;
  if (testServerUrl()) {
    console.log("Gate: the backup tests use the server TEST_DATABASE_URL names.");
    return phases;
  }
  for (const dir of sweepPostgres()) console.log(`Gate: stopped the Postgres a killed gate left in ${dir}.`);
  const dir = postgresDir(process.pid);
  const started = startPostgres(dir);
  if ("problem" in started) {
    console.log(
      `Gate: the backup tests use the checkout's Postgres, as one of the gate's own didn't start: ${started.problem}`,
    );
    return phases;
  }
  process.on("exit", () => stopPostgres(dir));
  console.log(`Gate: the backup tests use a Postgres of the gate's own, in ${dir}.`);
  return withEnv(phases, started.env);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(2);
  });
}
