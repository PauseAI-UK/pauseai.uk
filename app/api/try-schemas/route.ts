// Throwaway: which ways of picking a schema work through Netlify's database
// connection. Never merged.
import { Pool } from "pg";

export const dynamic = "force-dynamic";

async function attempt(name: string, work: () => Promise<unknown>) {
  try {
    return { name, ok: true, result: await work() };
  } catch (error) {
    return { name, ok: false, error: String(error) };
  }
}

export async function GET() {
  const base = process.env.NETLIFY_DB_URL ?? "";
  const withOptions = new URL(base);
  withOptions.searchParams.set("options", "-c search_path=try_b");
  const results = [
    await attempt("qualified names", async () => {
      const pool = new Pool({ connectionString: base, max: 1 });
      const { rows } = await pool.query(
        "SELECT (SELECT label FROM try_a.things) a, (SELECT label FROM try_b.things) b, (SELECT id FROM try_b.try_moved) moved",
      );
      await pool.end();
      return rows;
    }),
    await attempt("search_path in connection options", async () => {
      const pool = new Pool({ connectionString: withOptions.toString(), max: 1 });
      const { rows } = await pool.query("SELECT current_setting('search_path') path, (SELECT label FROM things) label");
      await pool.end();
      return rows;
    }),
    await attempt("SET LOCAL in a transaction", async () => {
      const pool = new Pool({ connectionString: base, max: 1 });
      const client = await pool.connect();
      await client.query("BEGIN");
      await client.query("SET LOCAL search_path = try_a");
      const { rows } = await client.query("SELECT current_setting('search_path') path, (SELECT label FROM things) label");
      await client.query("COMMIT");
      const after = await client.query("SELECT current_setting('search_path') path");
      client.release();
      await pool.end();
      return { inside: rows, after: after.rows };
    }),
    await attempt("connection host", async () => new URL(base).hostname.replace(/^[^.]+/, "…")),
  ];
  return Response.json(results);
}
