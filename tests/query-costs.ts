// Every query the node tests run, priced by Postgres's planner: a test that
// runs one priced over JIT's threshold fails (docs/code-structure.md, "How
// fast a query has to be"). CI's Postgres compiles such a query before
// running it, which can take seconds, so the test would time out there and
// pass here, where Postgres has no JIT.
//
// auto_explain, loaded into each connection the tests open, sends each
// statement's plan back to the connection as a notice, those inside PL/pgSQL
// functions too. Every connection is opened by Postgres.js, which the node
// tests' setup swaps for one that listens on each (pricingDriver), without
// the site's code knowing. psql, which makes and migrates the tests'
// databases, sets PGOPTIONS of its own, so its statements aren't priced
// (scripts/fresh-database.mjs).
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { JIT_ABOVE_COST } from "@/scripts/query-costs.mjs";

export { JIT_ABOVE_COST };

/**
 * What loads auto_explain into a connection, sending every plan back to it
 * as JSON. Only a superuser may load it as a connection opens, as the tests'
 * own Postgres and CI's let them.
 */
const PRICED = [
  "-c session_preload_libraries=auto_explain",
  "-c auto_explain.log_min_duration=0",
  "-c auto_explain.log_nested_statements=on",
  "-c auto_explain.log_format=json",
  "-c auto_explain.log_level=notice",
].join(" ");

/** A query's text, its whitespace run together, and what the planner priced it at. */
export type Priced = { query: string; cost: number };

/** The query and cost of a notice's plan, or undefined for a notice that isn't one. */
export function pricedPlan(message: string): Priced | undefined {
  const at = message.indexOf("plan:\n");
  if (!message.startsWith("duration: ") || at === -1) return undefined;
  const plan = JSON.parse(message.slice(at + "plan:\n".length)) as {
    "Query Text": string;
    Plan?: { "Total Cost"?: number };
  };
  return { query: plan["Query Text"].replace(/\s+/g, " ").trim(), cost: plan.Plan?.["Total Cost"] ?? 0 };
}

/** What a test file's queries came to: how many, and the costliest. */
export type Tally = { queries: number; costliest?: Priced };

/** Adds a query to `tally`. */
export function count(tally: Tally, priced: Priced): Tally {
  return {
    queries: tally.queries + 1,
    costliest: priced.cost > (tally.costliest?.cost ?? -1) ? priced : tally.costliest,
  };
}

/** Why the queries in `found` fail the test that ran them. */
export function tooCostly(found: Priced[]): string {
  return [
    `Priced over ${JIT_ABOVE_COST.toLocaleString("en-GB")}, which CI's Postgres compiles first, sometimes for seconds`,
    '(docs/code-structure.md, "How fast a query has to be"):',
    ...found.map(({ query, cost }) => `  ${Math.round(cost).toLocaleString("en-GB")}  ${query.slice(0, 300)}`),
  ].join("\n");
}

/** The line `npm test` ends with, from each test file's tally. */
export function summary(tallies: Tally[]): string {
  const queries = tallies.reduce((sum, tally) => sum + tally.queries, 0);
  const costliest = tallies.reduce<Priced | undefined>(
    (most, { costliest: one }) => (one && one.cost > (most?.cost ?? -1) ? one : most),
    undefined,
  );
  const priced = `Query costs: ${queries.toLocaleString("en-GB")} queries priced`;
  if (!costliest) return `${priced}.`;
  const over = costliest.cost > JIT_ABOVE_COST ? "over" : "under";
  return `${priced}, the costliest at ${Math.round(costliest.cost).toLocaleString("en-GB")}, ${over} ${JIT_ABOVE_COST.toLocaleString("en-GB")}: ${costliest.query.slice(0, 200)}`;
}

/**
 * Where a connection hands each priced query: the test file running now's.
 * On globalThis, as a pool opened by one test file's code can still be
 * connecting when the next file's setup has loaded this module afresh.
 */
const SEEN = Symbol.for("pauseai.queryCosts.seen");
type Holder = { [SEEN]?: (priced: Priced) => void };

type Postgres = typeof import("postgres").default;

/**
 * Postgres.js as `postgres` is, but each pool it opens hands every plan
 * among its notices to the latest `seen` given to priceQueries. Any other
 * notice goes to the pool's own listener. The node tests' setup mocks
 * "postgres" with it.
 */
export function pricingDriver(postgres: Postgres): Postgres {
  const pricing = (url: string, options: Parameters<Postgres>[1] = {}) =>
    postgres(url, {
      ...options,
      onnotice: (notice) => {
        const priced = pricedPlan(notice.message ?? "");
        if (priced) (globalThis as Holder)[SEEN]?.(priced);
        else if (options.onnotice) options.onnotice(notice);
      },
    });
  return Object.assign(pricing, postgres) as unknown as Postgres;
}

/**
 * Has every connection this process opens price its queries, handing each
 * to `seen`, the latest given. PGOPTIONS reaches each connection as it opens
 * (lib/server/db.server.ts).
 */
export function priceQueries(seen: (priced: Priced) => void): void {
  process.env.PGOPTIONS = PRICED;
  (globalThis as Holder)[SEEN] = seen;
}

/** Keeps a test file's tally in `dir`, a line of its own, for the run's summary. */
export function keepTally(dir: string, tally: Tally): void {
  appendFileSync(join(dir, `${process.pid}.jsonl`), `${JSON.stringify(tally)}\n`);
}
