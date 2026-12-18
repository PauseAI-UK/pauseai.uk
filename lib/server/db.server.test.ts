import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { afterEach, describe, expect, inject, it, vi } from "vitest";
import { closeDb, query, queryAsOwner, transaction, verifyFullUrl } from "./db.server";
import { describeWithDatabase, MAKES_DATABASES, useTestDatabase, withDatabaseDown } from "@/tests/database";
import { requestCookies } from "@/tests/next-headers";
import { FLOW_DATABASE_COOKIE } from "@/lib/server/fixtures/fixture-env.mjs";
import { copyDatabase, dropDatabase, runSql } from "@/scripts/fresh-database.mjs";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "./organisation.server";

// A copy of the stand-in, so one test can make cookies() throw as it does
// outside a request.
vi.mock("next/headers", async () => ({ ...(await import("@/tests/next-headers")) }));

/**
 * Runs `statement` in psql on `url`'s server, without blocking this process,
 * which hears meanwhile any connection the statement closes, as a server
 * does. (Blocked, its next query would be written to a closed connection.)
 */
async function psqlMeanwhile(statement: string) {
  await promisify(execFile)("psql", ["-X", "-q", "-d", process.env.NETLIFY_DB_URL!, "-c", statement]);
}

/** Terminates the server side of `pid`'s connection, as a dropped network would, waiting until it's gone. */
const terminate = (pid: number) => psqlMeanwhile(`SELECT pg_terminate_backend(${pid}, 5000)`);

const currentDatabase = async () => (await query<{ db: string }>("SELECT current_database() AS db"))[0].db;
const pid = async () => (await query<{ pid: number }>("SELECT pg_backend_pid() AS pid"))[0].pid;

describeWithDatabase("the database", () => {
  useTestDatabase();

  it("runs a query with parameters", async () => {
    expect(await query<{ sum: number }>("SELECT $1::int + $2::int AS sum", [1, 2])).toEqual([{ sum: 3 }]);
  });

  it("sends each value as text, read as the type the query gives it", async () => {
    const at = new Date("2026-12-09T14:05:06.007Z");
    expect(
      await query(
        "SELECT $1::jsonb AS a, $2::jsonb AS b, $3::boolean[] AS c, $4::timestamptz AS d, $5::bytea AS e, $6::int AS f, $7::text AS g",
        ['{"x":1}', { y: 2 }, [true, false], at, Buffer.from([1, 2]), 7, undefined],
      ),
    ).toEqual([{ a: { x: 1 }, b: { y: 2 }, c: [true, false], d: at, e: Buffer.from([1, 2]), f: 7, g: null }]);
  });

  it("commits a transaction that finishes", async () => {
    await transaction((db) => query("INSERT INTO audit_log (actor, action) VALUES ('a', 'kept')", [], db));
    expect(await query("SELECT action FROM audit_log")).toEqual([{ action: "kept" }]);
  });

  it("rolls back a transaction that throws", async () => {
    await expect(
      transaction(async (db) => {
        await query("INSERT INTO audit_log (actor, action) VALUES ('a', 'lost')", [], db);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await query("SELECT action FROM audit_log")).toEqual([]);
  });

  it("limits each query to the organisation in hand's rows, and files what it adds under it", async () => {
    const add = (actor: string) => query("INSERT INTO audit_log (actor, action) VALUES ($1, 'kept')", [actor]);
    const seen = () => query<{ actor: string }>("SELECT actor FROM audit_log ORDER BY id");
    await add("jo@pauseai.uk");
    await inOrganisation(ALLIANCE_ORGANISATION, () => add("sam@pauseai.uk"));
    expect(await seen()).toEqual([{ actor: "jo@pauseai.uk" }]);
    expect(await inOrganisation(ALLIANCE_ORGANISATION, seen)).toEqual([{ actor: "sam@pauseai.uk" }]);
    expect(await queryAsOwner("SELECT actor, org_id AS org FROM audit_log ORDER BY id")).toEqual([
      { actor: "jo@pauseai.uk", org: PAUSEAI_UK_ORGANISATION.id },
      { actor: "sam@pauseai.uk", org: ALLIANCE_ORGANISATION.id },
    ]);
  });

  it("limits a transaction from its first query to its last, and leaves the connection as the owner's", async () => {
    await queryAsOwner("INSERT INTO audit_log (actor, action, org_id) VALUES ('jo@pauseai.uk', 'kept', $1)", [
      PAUSEAI_UK_ORGANISATION.id,
    ]);
    const counted = await inOrganisation(ALLIANCE_ORGANISATION, () =>
      transaction(async (db) => {
        const first = await query<{ n: number }>("SELECT count(*)::int AS n FROM audit_log", [], db);
        await query("INSERT INTO audit_log (actor, action) VALUES ('sam@pauseai.uk', 'kept')", [], db);
        const last = await query<{ n: number; who: string }>(
          "SELECT count(*)::int AS n, current_user AS who FROM audit_log",
          [],
          db,
        );
        return [first, last];
      }),
    );
    expect(counted).toEqual([[{ n: 0 }], [{ n: 1, who: "site_queries" }]]);
    expect(
      await queryAsOwner("SELECT current_user = 'site_queries' AS limited, count(*)::int AS n FROM audit_log"),
    ).toEqual([{ limited: false, n: 2 }]);
  });

  it("refuses to file a row under another organisation, or to move one there", async () => {
    await expect(
      query("INSERT INTO audit_log (actor, action, org_id) VALUES ('a', 'kept', $1)", [ALLIANCE_ORGANISATION.id]),
    ).rejects.toThrow("row-level security");
    await query("INSERT INTO audit_log (actor, action) VALUES ('a', 'kept')");
    await expect(query("UPDATE audit_log SET org_id = $1", [ALLIANCE_ORGANISATION.id])).rejects.toThrow(
      "row-level security",
    );
  });

  it("warns the dev server, once, when the database is behind on migrations", async () => {
    const error = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      vi.stubEnv("NODE_ENV", "development");
      // The test database has no ledger, so it's behind.
      await closeDb();
      await query("SELECT 1");
      await vi.waitFor(() => expect(error).toHaveBeenCalledOnce());
      expect(error.mock.calls[0][0]).toContain("npm run db:migrate");
      await query("SELECT 1");
      expect(error).toHaveBeenCalledOnce();

      // Up to date: nothing to say.
      await queryAsOwner("CREATE TABLE schema_migrations (name text PRIMARY KEY)");
      await queryAsOwner("INSERT INTO schema_migrations SELECT unnest($1::text[])", [
        (await import("./migrations-check.server")).migrationNames(),
      ]);
      await closeDb();
      await query("SELECT 1");
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(error).toHaveBeenCalledOnce();

      // Unreachable: the check keeps quiet, and the query itself reports it.
      await withDatabaseDown(() => expect(query("SELECT 1")).rejects.toThrow());
      expect(error).toHaveBeenCalledOnce();

      // Not the dev server: no check.
      vi.stubEnv("NODE_ENV", "production");
      await queryAsOwner("DROP TABLE schema_migrations");
      await closeDb();
      await query("SELECT 1");
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(error).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllEnvs();
      error.mockRestore();
    }
  });

  it("can be closed and reopened", async () => {
    await closeDb();
    await closeDb();
    expect(await query("SELECT 1 AS one")).toEqual([{ one: 1 }]);
  });

  it("carries on after a connection is dropped while idle", async () => {
    await closeDb();
    const dropped = await pid();
    await terminate(dropped);
    expect(await pid()).not.toBe(dropped);
    expect(await query("SELECT 1 AS one")).toEqual([{ one: 1 }]);
  });

  it("carries on after a query is sent down a connection the server has closed", async () => {
    await closeDb();
    const dropped = await pid();
    // Blocked while the server closes it, as a paused Netlify function is,
    // so the next query is written to the closed connection.
    execFileSync("psql", [
      "-X",
      "-q",
      "-d",
      process.env.NETLIFY_DB_URL!,
      "-c",
      `SELECT pg_terminate_backend(${dropped}, 5000)`,
    ]);
    await expect(pid()).rejects.toThrow();
    // More at once than the pool has connections, so one of them is sent down the same one again.
    const pids = await Promise.all(Array.from({ length: 13 }, pid));
    expect(pids).not.toContain(dropped);
    await closeDb();
  });

  it("gives a failed query a stack naming the code that ran it, for the Errors page", async () => {
    async function loadsTheMissingTable() {
      return await query("SELECT * FROM no_such_table WHERE 1 = $1", [1]);
    }
    const failed = (await loadsTheMissingTable().catch((error: unknown) => error)) as Error;
    expect(failed.stack).toContain("loadsTheMissingTable");
  });

  it("prints no notice", async () => {
    const log = vi.spyOn(console, "log");
    try {
      await query("DO $$ BEGIN RAISE NOTICE 'hello'; END $$");
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  describe("in a fixture build, with the storyboard's cookie", () => {
    const flow = `pauseai_sb_unit_${process.pid}`;

    afterEach(async () => {
      requestCookies.clear();
      vi.unstubAllEnvs();
      await closeDb();
    });

    it("queries the database the cookie names, and the usual one without it", async () => {
      vi.stubEnv("DATA_FIXTURES", "1");
      copyDatabase(flow, inject("templateDatabase"));
      try {
        const usual = await currentDatabase();
        requestCookies.set(FLOW_DATABASE_COOKIE, flow);
        expect(await currentDatabase()).toBe(flow);
        // Both at once, in a transaction too.
        await transaction((db) => query("INSERT INTO audit_log (actor, action) VALUES ('a', 'flow')", [], db));
        expect(await query("SELECT action FROM audit_log")).toEqual([{ action: "flow" }]);
        requestCookies.delete(FLOW_DATABASE_COOKIE);
        expect(await currentDatabase()).toBe(usual);
        expect(await query("SELECT action FROM audit_log")).toEqual([]);
        // The flow's pool is closed once its connections have gone idle, and remade on the next query.
        requestCookies.set(FLOW_DATABASE_COOKIE, flow);
        const connections = () => runSql("postgres", `SELECT count(*) FROM pg_stat_activity WHERE datname = '${flow}'`);
        // Counted while a query runs, so the count can't miss them however slowly psql starts.
        const running = query("SELECT pg_sleep(1)");
        await vi.waitFor(() => expect(Number(connections()[0])).toBeGreaterThanOrEqual(1), { timeout: 5000 });
        await running;
        await vi.waitFor(() => expect(connections()).toEqual(["0"]), { timeout: 5000, interval: 200 });
        expect(await currentDatabase()).toBe(flow);
      } finally {
        await closeDb();
        dropDatabase(flow);
      }
      // Longer than the 5s default: it copies the migrated template, then
      // waits up to 5s for the pool to close, which a loaded machine slows.
    }, 30_000);

    it("closes a flow's connection still idle when closed", MAKES_DATABASES, async () => {
      vi.stubEnv("DATA_FIXTURES", "1");
      copyDatabase(flow, inject("templateDatabase"));
      requestCookies.set(FLOW_DATABASE_COOKIE, flow);
      // Closed straight after the query, well inside the second the
      // connection is kept idle. (Postgres.js opens a connection on a timer,
      // so a fake clock would stop it opening at all.)
      try {
        expect(await currentDatabase()).toBe(flow);
        await closeDb();
        expect(runSql("postgres", `SELECT count(*) FROM pg_stat_activity WHERE datname = '${flow}'`)).toEqual(["0"]);
      } finally {
        dropDatabase(flow);
      }
    });

    it("ignores a cookie naming any other database", async () => {
      vi.stubEnv("DATA_FIXTURES", "1");
      const usual = await currentDatabase();
      for (const value of ["postgres", "pauseai_sb_", "pauseai_sb_x; drop", `other_${flow}`, ""]) {
        requestCookies.set(FLOW_DATABASE_COOKIE, value);
        expect(await currentDatabase(), value).toBe(usual);
      }
    });

    it("stays quiet when the flow's database is dropped under an idle connection", MAKES_DATABASES, async () => {
      vi.stubEnv("DATA_FIXTURES", "1");
      const error = vi.spyOn(console, "error");
      const log = vi.spyOn(console, "log");
      copyDatabase(flow, inject("templateDatabase"));
      requestCookies.set(FLOW_DATABASE_COOKIE, flow);
      try {
        // Dropped while the connection is idle, inside the second it's kept.
        const cutOff = await pid();
        await psqlMeanwhile(`DROP DATABASE "${flow}" WITH (FORCE)`);
        // Made again, as the next flow with that name would: its first query opens a new connection.
        copyDatabase(flow, inject("templateDatabase"));
        expect(await pid()).not.toBe(cutOff);
        expect(error).not.toHaveBeenCalled();
        expect(log).not.toHaveBeenCalled();
      } finally {
        error.mockRestore();
        log.mockRestore();
        await closeDb();
        dropDatabase(flow);
      }
    });

    it("uses the usual database outside a request, where cookies() throws", async () => {
      vi.stubEnv("DATA_FIXTURES", "1");
      const headers = await import("next/headers");
      vi.spyOn(headers, "cookies").mockRejectedValue(new Error("cookies was called outside a request scope"));
      expect(await query("SELECT 1 AS one")).toEqual([{ one: 1 }]);
    });

    it("never looks at the cookie outside a fixture build", async () => {
      vi.stubEnv("DATA_FIXTURES", "0");
      const headers = await import("next/headers");
      const cookies = vi.spyOn(headers, "cookies");
      requestCookies.set(FLOW_DATABASE_COOKIE, flow);
      expect(await query("SELECT 1 AS one")).toEqual([{ one: 1 }]);
      expect(cookies).not.toHaveBeenCalled();
    });
  });
});

describe("without NETLIFY_DB_URL", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("refuses to connect", async () => {
    await closeDb();
    vi.stubEnv("NETLIFY_DB_URL", "");
    await expect(query("SELECT 1")).rejects.toThrow("NETLIFY_DB_URL is not set");
  });
});

describe("a server named in the URL itself", () => {
  afterEach(async () => {
    vi.unstubAllEnvs();
    await closeDb();
  });

  it("is looked up there, with no server options", async () => {
    await closeDb();
    vi.stubEnv("NETLIFY_DB_URL", "postgresql://nobody@nowhere.invalid:1/none");
    vi.stubEnv("PGOPTIONS", "");
    // No such name, or, where the network's own lookup is failing, no answer: either way it was the name looked up.
    await expect(query("SELECT 1")).rejects.toMatchObject({
      code: expect.stringMatching(/^(ENOTFOUND|EAI_AGAIN)$/),
      hostname: "nowhere.invalid",
    });
  });
});

describe("verifyFullUrl", () => {
  it("upgrades the modes that don't check the certificate", () => {
    expect(verifyFullUrl("postgresql://u:p@h/db?sslmode=require")).toBe("postgresql://u:p@h/db?sslmode=verify-full");
    expect(verifyFullUrl("postgresql://h/db?a=1&sslmode=prefer&b=2")).toBe(
      "postgresql://h/db?a=1&sslmode=verify-full&b=2",
    );
    expect(verifyFullUrl("postgresql://h/db?sslmode=verify-ca")).toBe("postgresql://h/db?sslmode=verify-full");
  });

  it("leaves other URLs alone", () => {
    for (const url of [
      "postgresql://vscode@localhost/db?host=/var/run/postgresql",
      "postgresql://h/db?sslmode=disable",
      "postgresql://h/db?sslmode=verify-full",
      "postgresql://h/db?sslmode=requires",
    ]) {
      expect(verifyFullUrl(url)).toBe(url);
    }
  });
});
