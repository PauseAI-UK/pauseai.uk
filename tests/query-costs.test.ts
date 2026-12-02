import { describe, expect, it } from "vitest";
import { count, pricedPlan, summary, tooCostly } from "./query-costs";

/** A notice as auto_explain sends one, its plan as JSON. */
const notice = (query: string, cost?: number) =>
  `duration: 0.042 ms  plan:\n${JSON.stringify({ "Query Text": query, Plan: cost === undefined ? undefined : { "Total Cost": cost } }, null, 2)}`;

describe("pricedPlan", () => {
  it("reads a plan's query and cost, its whitespace run together", () => {
    expect(pricedPlan(notice("SELECT *\n  FROM letters", 150_000.5))).toEqual({
      query: "SELECT * FROM letters",
      cost: 150_000.5,
    });
  });

  it("takes a plan with no top step as costing nothing, and passes over a notice that isn't a plan", () => {
    expect(pricedPlan(notice("SELECT 1"))).toEqual({ query: "SELECT 1", cost: 0 });
    expect(pricedPlan('relation "letters" already exists, skipping')).toBeUndefined();
    expect(pricedPlan("duration: 0.1 ms  statement: SELECT 1")).toBeUndefined();
  });
});

describe("count", () => {
  it("counts each query and keeps the costliest", () => {
    let tally = { queries: 0 };
    for (const [query, cost] of [
      ["a", 10],
      ["b", 30],
      ["c", 20],
    ] as const)
      tally = count(tally, { query, cost });
    expect(tally).toEqual({ queries: 3, costliest: { query: "b", cost: 30 } });
  });
});

describe("tooCostly", () => {
  it("names each query and its price", () => {
    expect(tooCostly([{ query: "SELECT 1", cost: 123_456.7 }])).toBe(
      'Priced over 100,000, which CI\'s Postgres compiles first, sometimes for seconds\n(docs/code-structure.md, "How fast a query has to be"):\n  123,457  SELECT 1',
    );
  });
});

describe("summary", () => {
  it("says how many were priced and the costliest, under or over the threshold", () => {
    const tallies = [
      { queries: 2, costliest: { query: "SELECT 1", cost: 50 } },
      { queries: 0 },
      { queries: 1_000, costliest: { query: "SELECT 2", cost: 99_999 } },
    ];
    expect(summary(tallies)).toBe(
      "Query costs: 1,002 queries priced, the costliest at 99,999, under 100,000: SELECT 2",
    );
    expect(summary([{ queries: 1, costliest: { query: "SELECT 3", cost: 100_001 } }])).toBe(
      "Query costs: 1 queries priced, the costliest at 100,001, over 100,000: SELECT 3",
    );
    expect(summary([{ queries: 0 }])).toBe("Query costs: 0 queries priced.");
  });
});
