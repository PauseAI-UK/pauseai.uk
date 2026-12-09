// Throwaway: whether the postgres driver, pipelining, brings a query under
// row-level security back to one trip through Netlify's pooler, beside pg.
// Never merged.
import { Pool } from "pg";
import postgres from "postgres";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function attempt(name: string, work: () => Promise<unknown>) {
  try {
    return { name, ok: true, result: await work() };
  } catch (error) {
    return { name, ok: false, error: String(error) };
  }
}

function stats(times: number[]) {
  const sorted = [...times].sort((a, b) => a - b);
  const at = (p: number) => Number(sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))].toFixed(2));
  return { runs: sorted.length, median: at(0.5), p90: at(0.9), min: at(0) };
}

async function timeIt(runs: number, work: () => Promise<unknown>) {
  await work();
  await work();
  const times: number[] = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    await work();
    times.push(performance.now() - start);
  }
  return stats(times);
}

const SETUP = "BEGIN; SET LOCAL app.organisation = 'ai-treaty'; SET LOCAL ROLE try_app";
const LOOKUP = "SELECT * FROM try_rls_things WHERE organisation = $1 AND id = $2";
const PLAIN = "SELECT * FROM try_plain_things WHERE organisation = $1 AND id = $2";
const COUNTS = "SELECT organisation, count(*)::int FROM try_rls_things GROUP BY 1 ORDER BY 1";
const TYPES =
  "SELECT 9007199254740993::bigint big, 42::int whole, 1.5::numeric dec, now() at, current_date day, '[2026-01-01,2026-02-01)'::tstzrange span, ARRAY['a','b'] texts, ARRAY[1,2]::bigint[] bigs, '{\"a\":1}'::jsonb doc, NULL::text none, true yes";

const kinds = (row: Record<string, unknown>) =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      `${value instanceof Date ? "Date" : Array.isArray(value) ? `array of ${typeof value[0]}` : value === null ? "null" : typeof value}: ${JSON.stringify(value)}`,
    ]),
  );

export async function GET() {
  const url = process.env.NETLIFY_DB_URL ?? "";
  const id = () => 1 + Math.floor(Math.random() * 300000);
  const pool = new Pool({ connectionString: url, max: 1 });
  const client = await pool.connect();
  const results: unknown[] = [];

  for (const prepare of [true, false]) {
    const label = prepare ? "postgres, prepared statements" : "postgres, no prepared statements";
    const sql = postgres(url, { max: 1, prepare, onnotice: () => {} });
    const lookup = (text: string) => sql.unsafe(text, ["ai-treaty", id()], { prepare });
    /** The setup, the query and the commit, handed over together on the one connection. */
    const together = async (text: string, values: (string | number)[]) => {
      const [, rows] = await Promise.all([
        sql.unsafe(SETUP),
        sql.unsafe(text, values, { prepare }),
        sql.unsafe("COMMIT"),
      ]);
      return rows;
    };
    results.push(
      await attempt(`${label}: connects and reads`, async () => (await sql.unsafe("SELECT 1 one"))[0]),
      await attempt(`${label}: handed over together, sees only its own`, async () => together(COUNTS, [])),
      await attempt(`${label}: handed over together, a lookup`, async () => together(LOOKUP, ["ai-treaty", 299999])),
      await attempt(`${label}: after it, role and setting`, async () => {
        return (await sql.unsafe("SELECT current_user, current_setting('app.organisation', true) organisation"))[0];
      }),
      await attempt(`${label}: handed over together, the query failing`, async () => {
        const settled = await Promise.allSettled([
          sql.unsafe(SETUP),
          sql.unsafe("SELECT * FROM no_such_table WHERE id = $1", [1], { prepare }),
          sql.unsafe("COMMIT"),
        ]);
        const after = await sql.unsafe("SELECT current_user, current_setting('app.organisation', true) organisation");
        return { settled: settled.map((s) => (s.status === "fulfilled" ? "ok" : String(s.reason))), after: after[0] };
      }),
      await attempt(`${label}: begin() with the three as a list`, async () => {
        const [, , rows] = await sql.begin((tx) => [
          tx.unsafe("SET LOCAL app.organisation = 'ai-treaty'"),
          tx.unsafe("SET LOCAL ROLE try_app"),
          tx.unsafe(COUNTS),
        ]);
        return rows;
      }),
      await attempt(`${label}: TIMING a lone lookup, no policy`, () => timeIt(40, () => lookup(PLAIN))),
      await attempt(`${label}: TIMING a lookup under the policy, handed over together`, () =>
        timeIt(40, () => together(LOOKUP, ["ai-treaty", id()])),
      ),
      await attempt(`${label}: TIMING a lookup under the policy, begin() with a list`, () =>
        timeIt(40, () =>
          sql.begin((tx) => [
            tx.unsafe("SET LOCAL app.organisation = 'ai-treaty'; SET LOCAL ROLE try_app"),
            tx.unsafe(LOOKUP, ["ai-treaty", id()], { prepare }),
          ]),
        ),
      ),
      await attempt(`${label}: what values come back as`, async () => kinds((await sql.unsafe(TYPES))[0])),
    );
    await sql.end();
  }

  results.push(
    await attempt("pg: TIMING a lone lookup, no policy (one trip)", () =>
      timeIt(40, () => client.query(PLAIN, ["ai-treaty", id()])),
    ),
    await attempt("pg: TIMING a lookup under the policy (three trips)", () =>
      timeIt(40, async () => {
        await client.query(SETUP);
        await client.query(LOOKUP, ["ai-treaty", id()]);
        await client.query("COMMIT");
      }),
    ),
    await attempt("pg: TIMING a lookup under the policy, the three sent without waiting", () =>
      timeIt(40, () =>
        Promise.all([client.query(SETUP), client.query(LOOKUP, ["ai-treaty", id()]), client.query("COMMIT")]),
      ),
    ),
    await attempt("pg: what values come back as", async () => kinds((await client.query(TYPES)).rows[0])),
    await attempt("bare SELECT 1 with pg: TIMING", () => timeIt(40, () => client.query("SELECT 1"))),
  );
  client.release();
  await pool.end();
  return Response.json(results);
}
