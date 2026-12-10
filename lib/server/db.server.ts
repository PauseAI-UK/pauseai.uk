import "server-only";
import { config } from "./config.server";
import postgres from "postgres";
import { flowDatabase } from "./flow-database.server";
import { migrationsBehindMessage } from "./migrations-check.server";
import { note } from "./problems.server";
import { timed } from "./request-timing.server";
import { asText } from "./db-text";
import { render, Sql } from "./sql.server";

// The only file that connects to the database (an Oxlint rule bans "postgres"
// anywhere else). Netlify Database's Postgres, at NETLIFY_DB_URL, through
// Postgres.js. Queries are plain SQL with $1-style parameters: no ORM.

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

async function warnIfBehind(db: Queryable): Promise<void> {
  try {
    const message = await migrationsBehindMessage(db);
    if (message) note(`\n⚠ ${message}\n`);
  } catch {
    // The database isn't reachable, or similar: the query that follows reports it.
  }
}

/** Something that runs a query: the pool, or a transaction's connection. */
export type Queryable = Pick<postgres.Sql, "unsafe">;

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
  // Waiting for a connection from the pool counts as waiting on the database.
  // Each statement is prepared once on a connection and reused after.
  return timed(async () => {
    const rows = await (on ?? (await getPool())).unsafe(text, values.map(asText), { prepare: true });
    return [...rows] as Row[];
  });
}

/** Runs `work` in a transaction, rolled back if it throws. */
export async function transaction<T>(work: (db: Queryable) => Promise<T>): Promise<T> {
  return (await (await getPool()).begin((db) => work(db))) as T;
}

/** Closes the pools, so tests can switch databases or exit. */
export async function closeDb(): Promise<void> {
  const ending = [pool, ...flowPools.values()];
  pool = undefined;
  flowPools.clear();
  await Promise.all(ending.map((each) => each?.end()));
}

/** A rehearsal on a deploy preview, never merged: the organisation and role sent with a query in one trip, through the site's own connection. */
export async function rehearsal(): Promise<Record<string, unknown>> {
  const db = await getPool();
  const opening = (org: number) =>
    db.unsafe("SELECT set_config('app.org', $1, true), set_config('role', 'site_queries', true)", [String(org)], {
      prepare: true,
    });
  const COUNT =
    "SELECT count(*)::int AS rows, current_user AS who, current_setting('app.org', true) AS org FROM rehearsal_rows WHERE id < $1";
  const count = () => db.unsafe(COUNT, ["100"], { prepare: true });
  const said: Record<string, unknown> = {};
  const step = async (name: string, work: () => Promise<unknown>) => {
    const start = performance.now();
    const ms = () => Math.round(performance.now() - start);
    said[name] = await work().then(
      (result) => ({ result, ms: ms() }),
      (refused: unknown) => ({ failed: String(refused), ms: ms() }),
    );
  };
  await step("results", async () => [
    ...(await db.unsafe("SELECT step, ok, what, said FROM rehearsal_results ORDER BY step")),
  ]);
  await step("pooled", async () => new URL(process.env.NETLIFY_DB_URL ?? "").hostname.includes("pooler"));
  await step("server", async () => [...(await db.unsafe("SELECT version(), current_user"))]);
  await step("as the owner", async () => [...(await count())]);
  for (const org of [1, 2, 1, 2]) {
    await step(`as organisation ${org}, in one trip`, async () => [...(await db.batch([opening(org), count()]))[1]]);
  }
  await step("as the owner again", async () => [...(await count())]);
  for (let i = 0; i < 3; i++) await step(`plain query ${i}`, async () => (await count()).length);
  for (let i = 0; i < 3; i++)
    await step(`batched query ${i}`, async () => (await db.batch([opening(1), count()])).length);
  await step("24 at once, organisations alternating", async () =>
    (await Promise.all(Array.from({ length: 24 }, (_, i) => db.batch([opening((i % 2) + 1), count()]))))
      .map(([, rows]) => `${rows[0].org}:${rows[0].rows}:${rows[0].who}`)
      .join(" "),
  );
  await step("24 owner queries at once, after", async () =>
    (await Promise.all(Array.from({ length: 24 }, () => count())))
      .map((rows) => `${rows[0].rows}:${rows[0].who}`)
      .join(" "),
  );
  await step("a transaction, its opening sent with its first query", async () =>
    db.begin(async (tx) => {
      const [, first] = await tx.batch([
        tx.unsafe("SELECT set_config('app.org', $1, true), set_config('role', 'site_queries', true)", ["2"], {
          prepare: true,
        }),
        tx.unsafe(COUNT, ["100"], { prepare: true }),
      ]);
      const later = await tx.unsafe(COUNT, ["100"], { prepare: true });
      return [first[0], later[0]];
    }),
  );
  await step("after the transaction", async () => [...(await count())]);
  await step("a failing query in a batch", async () => db.batch([opening(1), db.unsafe("SELECT 1/0")]));
  await step("after the failure", async () => [...(await count())]);
  await step("another organisation's row refused", async () =>
    db.batch([opening(2), db.unsafe("INSERT INTO rehearsal_rows (id, org_id, note) VALUES (50, 1, 'no')")]),
  );
  await step(
    "refresh through the owner's function, as the site's role",
    async () => (await db.batch([opening(1), db.unsafe("SELECT rehearsal_refresh()")])).length,
  );
  await step("a temporary table, as the site's role", async () =>
    db.begin(async (tx) => {
      await tx.batch([
        tx.unsafe("SELECT set_config('app.org', '1', true), set_config('role', 'site_queries', true)"),
        tx.unsafe("CREATE TEMP TABLE rehearsal_temp ON COMMIT DROP AS SELECT id FROM rehearsal_rows"),
      ]);
      return [...(await tx.unsafe("SELECT count(*)::int AS rows FROM rehearsal_temp"))];
    }),
  );
  return said;
}
