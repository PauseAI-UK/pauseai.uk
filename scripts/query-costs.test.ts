import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  analyzing,
  costReport,
  costlyQueries,
  drain,
  loggedPlans,
  ownServerUrl,
  parseArgs,
  planLines,
  planTracker,
  slowQueries,
  slowReport,
} from "./query-costs.mjs";

/** A plan as auto_explain logs it in JSON, each line of it after the first indented with a tab. */
function plan(query: string, cost: number, ms = 0.1, node: Record<string, unknown> = {}) {
  const json = JSON.stringify(
    { "Query Text": query, Plan: { "Node Type": "Seq Scan", "Total Cost": cost, ...node } },
    null,
    2,
  );
  return [`2026-11-25 00:00:00.000 UTC [1] LOG:  duration: ${ms} ms  plan:`, ...json.split("\n").map((l) => `\t${l}`)]
    .map((line) => `${line}\n`)
    .join("");
}

const log = [
  plan("SELECT 1", 5),
  plan("SELECT *\n  FROM supporters_listed", 150_000, 80),
  "2026-11-25 00:00:00.000 UTC [1] LOG:  some other line\n",
  plan("SELECT * FROM supporters_listed", 120_000, 95.5),
  plan("SELECT * FROM letters", 101_000, 60),
  "2026-11-25 00:00:00.000 UTC [1] LOG:  duration: 0.1 ms  plan:\n\t{ not json\n",
].join("");

describe("loggedPlans", () => {
  it("reads each plan and its time, passing over one it can't read", () => {
    const found = loggedPlans(log);
    expect(found.map(({ ms }) => ms)).toEqual([0.1, 80, 95.5, 60]);
    expect(found[1].plan["Query Text"]).toBe("SELECT *\n  FROM supporters_listed");
  });
});

describe("costlyQueries", () => {
  it("finds each query priced over the threshold, the most it cost, highest first", () => {
    expect(costlyQueries(log)).toEqual([
      { query: "SELECT * FROM supporters_listed", cost: 150_000 },
      { query: "SELECT * FROM letters", cost: 101_000 },
    ]);
    expect(costlyQueries(log, 200_000)).toEqual([]);
  });

  it("takes a plan with no top step as costing nothing", () => {
    const bare = `x LOG:  duration: 1 ms  plan:\n\t{"Query Text": "SELECT 2"}\n`;
    expect(costlyQueries(bare, -1)).toEqual([{ query: "SELECT 2", cost: 0 }]);
  });
});

describe("slowQueries", () => {
  it("keeps each query's slowest time and its plan then, slowest first", () => {
    const found = slowQueries(log);
    expect(found.map(({ query, ms }) => [query, ms])).toEqual([
      ["SELECT * FROM supporters_listed", 95.5],
      ["SELECT * FROM letters", 60],
      ["SELECT 1", 0.1],
    ]);
    expect(found[0].plan["Total Cost"]).toBe(120_000);
  });

  it("takes a plan with no top step as empty", () => {
    expect(slowQueries(`x LOG:  duration: 1 ms  plan:\n\t{"Query Text": "SELECT 2"}\n`)).toEqual([
      { query: "SELECT 2", ms: 1, plan: {} },
    ]);
  });
});

describe("planLines", () => {
  it("shows each step under the one it feeds, with what it ran on, its conditions, and its rows and time", () => {
    const node = {
      "Node Type": "Nested Loop",
      "Actual Rows": 20,
      "Actual Loops": 1,
      "Actual Total Time": 4123.4,
      "Join Filter": "(a.id = b.id)",
      Plans: [
        {
          "Node Type": "Index Scan",
          "Relation Name": "audit_log",
          "Index Name": "audit_log_at",
          "Index Cond": "(at > now())",
          "Actual Rows": 600000,
          "Actual Loops": 20,
          "Actual Total Time": 200.1,
        },
        { "Node Type": "Sort", "Sort Key": ["a.at DESC", "a.id"], "Total Cost": 12.6 },
        { "Node Type": "Result" },
      ],
    };
    expect(planLines(node)).toEqual([
      "Nested Loop (20 rows × 1, 4123.4 ms each) Join Filter: (a.id = b.id)",
      "  Index Scan on audit_log using audit_log_at (600000 rows × 20, 200.1 ms each) Index Cond: (at > now())",
      "  Sort (cost 13) Sort Key: a.at DESC, a.id",
      "  Result (cost 0)",
    ]);
  });
});

describe("costReport", () => {
  it("lists each, or says there's none, naming what ran them", () => {
    expect(costReport([{ query: "SELECT 1", cost: 123_456.7 }])).toBe(
      "Priced over 100,000, the most each cost:\n  123,457  SELECT 1",
    );
    expect(costReport([])).toBe("No query the tests ran is priced over 100,000.");
    expect(costReport([], 100_000, "the flows")).toBe("No query the flows ran is priced over 100,000.");
  });
});

describe("slowReport", () => {
  it("lists each with its plan, or says there's none", () => {
    const found = [{ query: "SELECT 1", ms: 75.25, plan: { "Node Type": "Result", "Total Cost": 1 } }];
    expect(slowReport(found)).toBe(
      "Over 50 ms on the full database, the longest each took, and its plan then:\n\n75.3 ms  SELECT 1\n    Result (cost 1)",
    );
    expect(slowReport([])).toBe("No statement took over 50 ms on the full database.");
  });
});

describe("analyzing", () => {
  it("logs the statements slower than the time given, with their counts and times", () => {
    expect(analyzing(20)).toContain("-c auto_explain.log_min_duration=20");
    expect(analyzing()).toContain("-c auto_explain.log_min_duration=50");
    expect(analyzing()).toContain("-c auto_explain.log_analyze=on");
  });
});

describe("planTracker", () => {
  it("finds the same however the log is cut into pieces, a plan split between two put back together", () => {
    for (const [read, by] of [
      [costlyQueries, "cost"],
      [slowQueries, "ms"],
    ] as const) {
      for (const size of [7, 50, 333, log.length]) {
        const tracker = planTracker(read as (log: string) => { query: string }[], by as never);
        for (let at = 0; at < log.length; at += size) tracker.add(log.slice(at, at + size));
        expect(tracker.found()).toEqual(read(log));
      }
    }
  });
});

describe("parseArgs", () => {
  it("picks the mode and passes the rest on", () => {
    expect(parseArgs([])).toEqual({ mode: "tests", rest: [] });
    expect(parseArgs(["lib/supporters"])).toEqual({ mode: "tests", rest: ["lib/supporters"] });
    expect(parseArgs(["--storyboard", "-g", "Supporters"])).toEqual({ mode: "storyboard", rest: ["-g", "Supporters"] });
    expect(parseArgs(["--full-size", "lib/politicians"])).toEqual({ mode: "full-size", rest: ["lib/politicians"] });
  });

  it("refuses both modes at once, and the full size with no tests named", () => {
    expect(parseArgs(["--storyboard", "--full-size", "lib"])).toHaveProperty("problem");
    expect(parseArgs(["--full-size"])).toHaveProperty("problem");
  });
});

describe("ownServerUrl", () => {
  it("names the server on its socket, as TEST_DATABASE_URL would", () => {
    expect(ownServerUrl({ PGHOST: "/dev/shm/gate-postgres-1", PGPORT: "5432", PGUSER: "dev" })).toBe(
      "postgresql://dev@localhost/postgres?host=%2Fdev%2Fshm%2Fgate-postgres-1&port=5432",
    );
  });
});

describe("drain", () => {
  it("hands over whole lines as the file grows, emptying it, and the rest once stopped", async () => {
    const dir = mkdtempSync(join(tmpdir(), "query-costs-"));
    const file = join(dir, "log");
    writeFileSync(file, "one\ntw");
    const taken: string[] = [];
    const stop = drain(file, (text: string) => taken.push(text), 10);
    await new Promise((resolve) => setTimeout(resolve, 50));
    appendFileSync(file, "o\nthree");
    await new Promise((resolve) => setTimeout(resolve, 50));
    stop();
    expect(taken.join("")).toBe("one\ntwo\nthree");
    expect(taken.at(-1)).toBe("three");
    rmSync(dir, { recursive: true, force: true });
  });
});
