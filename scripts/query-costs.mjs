#!/usr/bin/env node
// The plans Postgres makes for the queries the code runs, read from its log
// through auto_explain (docs/code-structure.md, "How fast a query has to be").
//
//   npm run query-costs                              # every node test: the queries priced over JIT's threshold
//   npm run query-costs -- lib/supporters            # the tests Vitest picks by these
//   npm run query-costs -- --storyboard              # every flow of the storyboard, the same
//   npm run query-costs -- --storyboard -g 'Supporters'   # the flows Playwright picks by these
//   npm run query-costs -- --full-size lib/politicians    # the tests named, on a database filled to a year's size: each slow statement, its time and plan
//
// CI's Postgres compiles a query priced over JIT's threshold before running
// it, which can take seconds, so a test or flow that runs one times out in CI
// and passes here in milliseconds. CI runs the first form, and fails on any
// such query. The storyboard's pages run their queries on fresh databases
// too, so `--storyboard` runs the flows on a fixture server of its own, as
// `npm run test:storyboard` does, which builds into .next.
//
// `--full-size` fills a database once (scripts/query-costs-full-size.sql),
// and each test file named copies it, keeping its rows (tests/database.ts):
// the tests were written for an empty database, so some fail, but each
// query they run is planned on the full one, as production plans it, with
// the tables analysed. It lists each statement slower than SLOW_MS, the
// slowest time each took, and its plan, with the rows and time of each step.
//
// Each runs on a Postgres of its own (scripts/own-postgres.mjs), in memory,
// with auto_explain loaded into every connection through PGOPTIONS. It reads
// the plans from the server's log as they come, statements inside PL/pgSQL
// functions too, emptying the log as it goes.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, truncateSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { databaseUrl, freshDatabase, runSql } from "./fresh-database.mjs";
import { postgresDir, startPostgres, stopPostgres } from "./own-postgres.mjs";

/** jit_above_cost's default: a query priced over it is compiled where Postgres has JIT. */
export const JIT_ABOVE_COST = 100_000;

/** A statement slower than this, in milliseconds, on the full database, is listed: a page's query should take a few. */
export const SLOW_MS = 50;

/** What loads auto_explain into a connection, logging every plan as JSON, those inside functions too. */
export const AUTO_EXPLAIN = [
  "-c session_preload_libraries=auto_explain",
  "-c auto_explain.log_min_duration=0",
  "-c auto_explain.log_nested_statements=on",
  "-c auto_explain.log_format=json",
].join(" ");

/** The same, for the statements slower than `ms`, each run with EXPLAIN ANALYZE's counts and times. */
export function analyzing(ms = SLOW_MS) {
  return [
    "-c session_preload_libraries=auto_explain",
    `-c auto_explain.log_min_duration=${ms}`,
    "-c auto_explain.log_analyze=on",
    "-c auto_explain.log_nested_statements=on",
    "-c auto_explain.log_format=json",
  ].join(" ");
}

/** A query's text, its whitespace run together, by which its plans are grouped. */
const queryText = (plan) => String(plan["Query Text"]).replace(/\s+/g, " ").trim();

/**
 * The plans in `log`, Postgres's log with auto_explain's in it: each one's
 * JSON and how long its statement took, in milliseconds. A plan that can't
 * be read is passed over.
 *
 * @returns {{ ms: number, plan: Record<string, any> }[]}
 */
export function loggedPlans(log) {
  const lines = log.split("\n");
  const found = [];
  for (let i = 0; i < lines.length; i++) {
    const head = /duration: ([\d.]+) ms {2}plan:$/.exec(lines[i]);
    if (!head) continue;
    // The plan follows, each of its lines indented with a tab.
    const body = [];
    while (lines[i + 1]?.startsWith("\t")) body.push(lines[++i].slice(1));
    try {
      found.push({ ms: Number(head[1]), plan: JSON.parse(body.join("\n")) });
    } catch {
      // Cut short, as the log's last line can be when a run is stopped.
    }
  }
  return found;
}

/**
 * The queries in `log` priced over `threshold`: each query's text and the
 * most it cost, highest first.
 *
 * @returns {{ query: string, cost: number }[]}
 */
export function costlyQueries(log, threshold = JIT_ABOVE_COST) {
  const found = loggedPlans(log)
    .map(({ plan }) => ({ query: queryText(plan), cost: plan.Plan?.["Total Cost"] ?? 0 }))
    .filter(({ cost }) => cost > threshold);
  return most(found, "cost");
}

/**
 * The statements in `log`, as `analyzing` logs them: each query's text, the
 * longest it took and the plan it took that long with, slowest first.
 *
 * @returns {{ query: string, ms: number, plan: Record<string, any> }[]}
 */
export function slowQueries(log) {
  return most(
    loggedPlans(log).map(({ ms, plan }) => ({ query: queryText(plan), ms, plan: plan.Plan ?? {} })),
    "ms",
  );
}

/**
 * Of `found`, the one with the highest `by` for each query, highest first.
 *
 * @template {{ query: string }} T
 * @param {T[]} found
 * @param {keyof T} by
 * @returns {T[]}
 */
function most(found, by) {
  const kept = new Map();
  for (const one of found) if (!(kept.get(one.query)?.[by] >= one[by])) kept.set(one.query, one);
  return [...kept.values()].sort((a, b) => b[by] - a[by]);
}

/**
 * A plan's steps as lines, each indented under the one it feeds: what it
 * does, to what, by which index or condition, and, where it was run, the
 * rows it gave, the loops, and the time of each loop.
 */
export function planLines(node, depth = 0) {
  const what = [
    node["Node Type"],
    node["Relation Name"] && `on ${node["Relation Name"]}`,
    node["Index Name"] && `using ${node["Index Name"]}`,
  ]
    .filter(Boolean)
    .join(" ");
  const condition = ["Index Cond", "Hash Cond", "Join Filter", "Filter", "Sort Key"]
    .filter((key) => node[key])
    .map((key) => `${key}: ${[node[key]].flat().join(", ")}`)
    .join("; ");
  const ran =
    node["Actual Rows"] === undefined
      ? `cost ${Math.round(node["Total Cost"] ?? 0)}`
      : `${node["Actual Rows"]} rows × ${node["Actual Loops"]}, ${node["Actual Total Time"]} ms each`;
  const line = `${"  ".repeat(depth)}${what} (${ran})${condition ? ` ${condition}` : ""}`;
  return [line, ...(node.Plans ?? []).flatMap((child) => planLines(child, depth + 1))];
}

/** The report of costlyQueries: `what` ran them. */
export function costReport(found, threshold = JIT_ABOVE_COST, what = "the tests") {
  if (found.length === 0) return `No query ${what} ran is priced over ${threshold.toLocaleString("en-GB")}.`;
  return [
    `Priced over ${threshold.toLocaleString("en-GB")}, the most each cost:`,
    ...found.map(({ query, cost }) => `  ${Math.round(cost).toLocaleString("en-GB")}  ${query.slice(0, 300)}`),
  ].join("\n");
}

/** The report of slowQueries. */
export function slowReport(found, ms = SLOW_MS) {
  if (found.length === 0) return `No statement took over ${ms} ms on the full database.`;
  return [
    `Over ${ms} ms on the full database, the longest each took, and its plan then:`,
    ...found.flatMap(({ query, ms: took, plan }) => [
      "",
      `${took.toFixed(1)} ms  ${query.slice(0, 500)}`,
      ...planLines(plan).map((line) => `    ${line}`),
    ]),
  ].join("\n");
}

/**
 * Reads `file` as it grows, a whole number of lines at a time, handing each
 * to `take` and emptying the file, so a run's plans, which can come to
 * gigabytes, never pile up. Postgres appends to its log, so it writes on at
 * the start once the file is emptied. Returns what stops it, after a last read.
 */
export function drain(file, take, every = 1000) {
  let rest = "";
  const read = () => {
    const text = rest + readFileSync(file, "utf8");
    truncateSync(file);
    const end = text.lastIndexOf("\n");
    rest = text.slice(end + 1);
    if (end >= 0) take(text.slice(0, end + 1));
  };
  const timer = setInterval(read, every);
  return () => {
    clearInterval(timer);
    read();
    if (rest) take(rest);
  };
}

/**
 * Keeps, across the pieces of a log handed to `add`, what `read` finds in
 * them (costlyQueries or slowQueries), the highest `by` for each query. A
 * plan split between two pieces is put back together, as each piece ends at
 * a line's end and a plan's lines run on, indented.
 *
 * @template {{ query: string }} T
 * @param {(log: string) => T[]} read
 * @param {keyof T} by
 */
export function planTracker(read, by) {
  let found = [];
  let pending = "";
  const parse = (text) => {
    found = most([...found, ...read(text)], by);
  };
  return {
    add(text) {
      const all = pending + text;
      // Hold back from the last plan's start, which may go on in the next piece, or else the last line, unfinished.
      const last = all.lastIndexOf("plan:\n");
      const cut = last === -1 ? all.lastIndexOf("\n") + 1 : all.lastIndexOf("\n", last) + 1;
      parse(all.slice(0, cut));
      pending = all.slice(cut);
    },
    found() {
      parse(pending);
      pending = "";
      return found;
    },
  };
}

/** What a run of the script does, from its arguments: the mode, and the rest for Vitest or Playwright. */
export function parseArgs(argv) {
  const storyboard = argv.includes("--storyboard");
  const fullSize = argv.includes("--full-size");
  const rest = argv.filter((arg) => arg !== "--storyboard" && arg !== "--full-size");
  if (storyboard && fullSize) return { problem: "--storyboard and --full-size can't be run together." };
  if (fullSize && rest.length === 0)
    return {
      problem: "Name the tests for --full-size, such as lib/politicians: each test file copies the full database.",
    };
  return { mode: storyboard ? "storyboard" : fullSize ? "full-size" : "tests", rest };
}

/** The URL of the server `env` reaches (postgresEnv), as TEST_DATABASE_URL names a server. */
export function ownServerUrl(env) {
  return `postgresql://${encodeURIComponent(env.PGUSER)}@localhost/postgres?host=${encodeURIComponent(env.PGHOST)}&port=${env.PGPORT}`;
}

/** Where `--full-size` puts the tests' own output. */
export const TESTS_LOG = "tmp/query-costs/tests.log";

/** The database `--full-size` fills, which each test file copies. */
export const FULL_DATABASE = "query_costs_full_size";

/** A port nothing is listening on, for the storyboard's server of its own. */
function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

/** Runs `command` with `env` added, its output this script's or else to the file `log`, and returns its exit code. */
function run(command, args, env, log) {
  const out = log === undefined ? "inherit" : openSync(log, "w");
  const child = spawn(command, args, { stdio: ["inherit", out, out], env: { ...process.env, ...env } });
  return new Promise((resolve) => child.on("close", (code) => resolve(code ?? 1)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = parseArgs(process.argv.slice(2));
  if ("problem" in args) {
    console.error(args.problem);
    process.exit(2);
  }
  // A server of its own, whose log it can empty as it reads it.
  const dir = postgresDir(process.pid);
  const started = startPostgres(dir);
  if (!("env" in started)) {
    console.error(`A Postgres of its own didn't start: ${started.problem}`);
    process.exit(1);
  }
  const outbox = mkdtempSync(join(tmpdir(), "query-costs-outbox-"));
  process.on("exit", () => {
    stopPostgres(dir);
    rmSync(outbox, { recursive: true, force: true });
  });
  // Every database made on it, whatever .env.local says, as TEST_DATABASE_URL in the environment comes first.
  Object.assign(process.env, started.env, { TEST_DATABASE_URL: ownServerUrl(started.env) });

  const fullSize = args.mode === "full-size";
  const tracker = fullSize ? planTracker(slowQueries, "ms") : planTracker(costlyQueries, "cost");
  let status;
  if (fullSize) {
    console.log(`Filling ${FULL_DATABASE} to a year's size…`);
    freshDatabase(FULL_DATABASE);
    const fill = spawnSync(
      "psql",
      [
        "-X",
        "-q",
        "-1",
        "-v",
        "ON_ERROR_STOP=1",
        "-d",
        databaseUrl(FULL_DATABASE),
        "-f",
        "scripts/query-costs-full-size.sql",
      ],
      { stdio: "inherit" },
    );
    if (fill.status !== 0) {
      console.error(
        "The fill failed, as psql says above: scripts/query-costs-full-size.sql needs to follow the tables as they are.",
      );
      process.exit(1);
    }
    runSql(FULL_DATABASE, "ANALYZE");
    const stop = drain(join(dir, "log"), (text) => tracker.add(text));
    // A file at a time, so each statement's time is its own, not its share of a machine the other files are using.
    // Into a log of their own: a test that fails on the full tables can print a diff of thousands of rows.
    console.log(`Running the tests, a file at a time, their output in ${TESTS_LOG}…`);
    mkdirSync(dirname(TESTS_LOG), { recursive: true });
    await run(
      "npx",
      ["vitest", "run", "--project", "node", "--no-file-parallelism", "--reporter=dot", ...args.rest],
      { PGOPTIONS: analyzing(), QUERY_COSTS_TEMPLATE: FULL_DATABASE },
      TESTS_LOG,
    );
    stop();
    console.log(`\n${slowReport(tracker.found())}`);
    console.log(
      `\nSome tests fail here, as they were written for an empty database: their queries are planned all the same. Each statement's text says whose it is: one with no WHERE on a big table is likely a test's own.`,
    );
    process.exit(0);
  }

  const stop = drain(join(dir, "log"), (text) => tracker.add(text));
  if (args.mode === "storyboard") {
    // A server of its own, on a port of its own, so it's never the checkout's server, built on another Postgres.
    const port = await freePort();
    status = await run("npx", ["playwright", "test", ...args.rest], {
      PGOPTIONS: AUTO_EXPLAIN,
      LOCAL_URL: `http://localhost:${port}`,
      OUTBOX_DIR: outbox,
    });
  } else {
    status = await run("npx", ["vitest", "run", "--project", "node", ...args.rest], { PGOPTIONS: AUTO_EXPLAIN });
  }
  stop();
  const found = tracker.found();
  console.log(`\n${costReport(found, JIT_ABOVE_COST, args.mode === "storyboard" ? "the flows" : "the tests")}`);
  if (status !== 0)
    console.log(`\n${args.mode === "storyboard" ? "A flow" : "A test"} failed, so its queries may be missing.`);
  process.exit(status !== 0 || found.length > 0 ? 1 : 0);
}
