// Throwaway: whether row-level security works through Netlify's database
// connection, and what it costs. Never merged.
import { Pool, type PoolClient } from "pg";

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

async function scoped<T>(client: PoolClient, organisation: string, role: boolean, work: () => Promise<T>) {
  await client.query(
    `BEGIN; SET LOCAL app.organisation = '${organisation}';${role ? " SET LOCAL ROLE try_app;" : ""}`,
  );
  try {
    return await work();
  } finally {
    await client.query("COMMIT");
  }
}

export async function GET() {
  const pool = new Pool({ connectionString: process.env.NETLIFY_DB_URL, max: 1 });
  const client = await pool.connect();
  const id = () => 1 + Math.floor(Math.random() * 300000);
  const results = [
    await attempt("notes from the migration", async () => (await client.query("SELECT * FROM try_notes")).rows),
    await attempt("site's role", async () => {
      const { rows } = await client.query(
        "SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user",
      );
      return rows;
    }),
    await attempt("as the site's role, with ai-treaty set: counts by organisation", () =>
      scoped(client, "ai-treaty", false, async () => {
        return (await client.query("SELECT organisation, count(*) FROM try_rls_things GROUP BY 1 ORDER BY 1")).rows;
      }),
    ),
    await attempt("as try_app, with ai-treaty set: counts by organisation", () =>
      scoped(client, "ai-treaty", true, async () => {
        return (await client.query("SELECT organisation, count(*) FROM try_rls_things GROUP BY 1 ORDER BY 1")).rows;
      }),
    ),
    await attempt("as try_app, with nothing set", async () => {
      await client.query("BEGIN; SET LOCAL ROLE try_app;");
      try {
        return (await client.query("SELECT count(*) FROM try_rls_things")).rows;
      } finally {
        await client.query("ROLLBACK");
      }
    }),
    await attempt("as try_app, inserting another organisation's row", async () => {
      await client.query("BEGIN; SET LOCAL app.organisation = 'ai-treaty'; SET LOCAL ROLE try_app;");
      try {
        return (await client.query("INSERT INTO try_rls_things VALUES ('germany', 999999, 'x')")).rowCount;
      } finally {
        await client.query("ROLLBACK");
      }
    }),
    await attempt("after the transaction: role and setting", async () => {
      return (await client.query("SELECT current_user, current_setting('app.organisation', true) organisation")).rows;
    }),
    await attempt("plan with the policy", () =>
      scoped(client, "ai-treaty", true, async () => {
        const { rows } = await client.query(
          "EXPLAIN ANALYZE SELECT * FROM try_rls_things WHERE id = 299999 AND organisation = 'ai-treaty'",
        );
        return rows.map((row) => row["QUERY PLAN"]);
      }),
    ),
    await attempt("timing: one lookup, today's way (one trip)", () =>
      timeIt(40, () =>
        client.query("SELECT * FROM try_plain_things WHERE organisation = $1 AND id = $2", ["ai-treaty", id()]),
      ),
    ),
    await attempt("timing: one lookup in a transaction with the setting and role (three trips)", () =>
      timeIt(40, () =>
        scoped(client, "ai-treaty", true, () =>
          client.query("SELECT * FROM try_rls_things WHERE organisation = $1 AND id = $2", ["ai-treaty", id()]),
        ),
      ),
    ),
    await attempt("timing: a bare SELECT 1 (one trip)", () => timeIt(40, () => client.query("SELECT 1"))),
    await attempt("timing: counting one organisation's 100,000 rows, plain", () =>
      timeIt(10, () => client.query("SELECT count(*) FROM try_plain_things WHERE organisation = 'ai-treaty'")),
    ),
    await attempt("timing: counting one organisation's 100,000 rows, by the policy alone", () =>
      timeIt(10, () =>
        scoped(client, "ai-treaty", true, () => client.query("SELECT count(*) FROM try_rls_things")),
      ),
    ),
  ];
  client.release();
  await pool.end();
  return Response.json(results);
}
