import "server-only";
import { config } from "./config.server";
import postgres from "postgres";
import { flowDatabase } from "./flow-database.server";
import { migrationsBehindMessage } from "./migrations-check.server";
import { currentOrganisation } from "./organisation.server";
import { note } from "./problems.server";
import { timed } from "./request-timing.server";
import { asText } from "./db-text";
import { render, Sql } from "./sql.server";

// The only file that connects to the database (an Oxlint rule bans "postgres"
// anywhere else). Netlify Database's Postgres, at NETLIFY_DB_URL, through
// Postgres.js. Queries are plain SQL with $1-style parameters: no ORM.
//
// Every query is limited to one organisation's rows (lib/organisations.ts),
// by row-level security (netlify/database/migrations/0197_organisations.sql).
// Each goes in a transaction that opens by naming the organisation in the
// setting app.org, and switching to the role the policies apply to,
// site_queries: the site connects as the database's owner, whom they don't.
// The opening and the query are sent together, so they cost one trip to the
// database, as the query alone would. Both settings end with the
// transaction, so the connection goes back to the pool as the owner's.
// They can't be given as the connection is made, as Netlify's pooler refuses
// a setting given then.

let pool: postgres.Sql | undefined;

// A fixture build (DATA_FIXTURES=1) also serves the storyboard, which gives
// each flow its own database and names it in a cookie: one small pool per
// database, let go once a connection has closed. Production never looks at
// the cookie.
const flowPools = new Map<string, postgres.Sql>();

async function getPool(): Promise<postgres.Sql> {
  const connectionString = process.env.NETLIFY_DB_URL;
  if (!connectionString) throw new Error("NETLIFY_DB_URL is not set");
  if (config.fixtures) {
    const name = await flowDatabase();
    if (name) return flowPool(connectionString, name);
  }
  if (pool) return pool;
  // A staff page's queries go out at once, and the busiest pages ask a dozen
  // or more, so each waits for the one before only past twelve. Each function
  // instance holds its own pool, and the database takes hundreds of
  // connections. A connection is kept a minute once idle, as opening one
  // takes several round trips: a staff member's next click reuses it. A
  // connection the server drops while idle is opened again by the next query.
  pool = connect(connectionString, { max: 12, idle_timeout: 60 });
  // The dev server says in its terminal when the database needs
  // npm run db:migrate, rather than a page failing on a missing table.
  // Netlify's own databases are migrated on deploy, so only in development.
  if (config.nodeEnv === "development") void warnIfBehind(pool);
  return pool;
}

function flowPool(connectionString: string, name: string): postgres.Sql {
  const existing = flowPools.get(name);
  if (existing) return existing;
  const url = new URL(connectionString);
  url.pathname = `/${name}`;
  // Its connections close after a second idle, and the pool is let go when
  // one does, so a run of hundreds of flows doesn't keep hundreds of pools.
  // The flow's database is dropped when its test ends, which cuts off any
  // connection still idle: that closes it too.
  const flow = connect(url.toString(), {
    max: 2,
    idle_timeout: 1,
    onclose: () => {
      if (flowPools.get(name) === flow) flowPools.delete(name);
    },
  });
  flowPools.set(name, flow);
  return flow;
}

/**
 * A pool on `connectionString`. Postgres.js takes a Unix socket's directory
 * and port as options rather than from the URL, where the tests' and
 * scripts' own servers give them (`?host=/dir&port=5433`). The server
 * options in PGOPTIONS reach each connection, as libpq's do: that's how
 * npm run query-costs loads auto_explain. A notice, such as "already
 * exists, skipping", isn't printed.
 *
 * Every value is sent as text (asText), which Postgres.js would otherwise
 * rewrite by the parameter's type: JSON-encoding a string again for a jsonb
 * one, say. Its serializers are each set to leave the text as it is.
 */
function connect(
  connectionString: string,
  options: postgres.Options<Record<string, postgres.PostgresType>>,
): postgres.Sql {
  const url = new URL(verifyFullUrl(connectionString));
  const { host, port } = Object.fromEntries(url.searchParams) as { host?: string; port?: string };
  url.searchParams.delete("host");
  url.searchParams.delete("port");
  const sql = postgres(url.toString(), {
    ...(host && { host }),
    ...(port && { port: Number(port) }),
    ...(config.pgOptions && { connection: { options: config.pgOptions } }),
    onnotice: () => {},
    ...options,
  });
  const { serializers } = sql.options;
  for (const type of Object.keys(serializers)) serializers[Number(type)] = (text: string) => text;
  return sql;
}

/**
 * Netlify's URL says sslmode=require, which to Postgres.js, as to libpq,
 * means encrypt but don't check the certificate. Saying verify-full checks
 * that the certificate is the server's.
 */
export function verifyFullUrl(connectionString: string): string {
  return connectionString.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/, "$1verify-full");
}

async function warnIfBehind(db: postgres.Sql): Promise<void> {
  try {
    const message = await migrationsBehindMessage((text) => db.unsafe(text));
    if (message) note(`\n⚠ ${message}\n`);
  } catch {
    // The database isn't reachable, or similar: the query that follows reports it.
  }
}

/**
 * Names the organisation and switches to the site's role, for the rest of
 * the transaction. Prepared, as the queries are.
 */
const OPENING = "SELECT set_config('app.org', $1, true), set_config('role', 'site_queries', true)";

type Rows = readonly object[];

/** A transaction's connection, as transaction() hands it to its work, for query() to run its queries on. */
export type Queryable = { readonly run: (text: string, values: (string | null)[]) => Promise<Rows> };

/** Runs one query, its text with $1-style parameters and their values, or a statement built with sql`…`, and returns its rows. */
export async function query<Row extends object = Record<string, unknown>>(
  text: string,
  values?: unknown[],
  db?: Queryable,
): Promise<Row[]>;
export async function query<Row extends object = Record<string, unknown>>(
  statement: Sql,
  db?: Queryable,
): Promise<Row[]>;
export async function query<Row extends object = Record<string, unknown>>(
  statement: string | Sql,
  valuesOrDb?: unknown[] | Queryable,
  db?: Queryable,
): Promise<Row[]> {
  const { text, values } =
    statement instanceof Sql ? render(statement) : { text: statement, values: (valuesOrDb as unknown[]) ?? [] };
  const on = statement instanceof Sql ? (valuesOrDb as Queryable | undefined) : db;
  const asTexts = values.map(asText);
  if (on) return [...(await on.run(text, asTexts))] as Row[];
  const organisation = String((await currentOrganisation()).id);
  // Waiting for a connection from the pool counts as waiting on the database.
  // Each statement is prepared once on a connection and reused after.
  return timed(async () => {
    const pool = await getPool();
    const [, rows] = await pool.batch([
      pool.unsafe(OPENING, [organisation], { prepare: true }),
      pool.unsafe(text, asTexts, { prepare: true }),
    ]);
    return [...rows] as Row[];
  });
}

/**
 * Runs `work` in a transaction, rolled back if it throws. Postgres.js waits
 * for BEGIN before handing over the transaction, so the opening goes with
 * its first query rather than costing a trip of its own.
 */
export async function transaction<T>(work: (db: Queryable) => Promise<T>): Promise<T> {
  const organisation = String((await currentOrganisation()).id);
  const pool = await getPool();
  return (await pool.begin((tx) => {
    let opened = false;
    const run = (text: string, values: (string | null)[]): Promise<Rows> =>
      timed(async () => {
        if (opened) return tx.unsafe(text, values, { prepare: true });
        opened = true;
        const [, rows] = await tx.batch([
          tx.unsafe(OPENING, [organisation], { prepare: true }),
          tx.unsafe(text, values, { prepare: true }),
        ]);
        return rows;
      });
    return work({ run });
  })) as T;
}

/**
 * Runs a query as the database's owner, whom the policies don't limit, on
 * every organisation's rows: for the tests' and scripts' own housekeeping,
 * such as emptying the tables. Never the site's: tests/checks/database.test.ts
 * fails on its use anywhere else.
 */
export async function queryAsOwner<Row extends object = Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
): Promise<Row[]> {
  return [...(await (await getPool()).unsafe(text, values.map(asText), { prepare: true }))] as Row[];
}

/** Closes the pools, so tests can switch databases or exit. */
export async function closeDb(): Promise<void> {
  const ending = [pool, ...flowPools.values()];
  pool = undefined;
  flowPools.clear();
  await Promise.all(ending.map((each) => each?.end()));
}
