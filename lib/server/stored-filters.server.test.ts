import { describe, expect, it } from "vitest";
import { migrate } from "@/scripts/db-migrate.mjs";
import { describeWithDatabase, MAKES_DATABASES, useDatabaseUpTo } from "@/tests/database";
import { defineStaffList } from "@/lib/staff-lists";
import { PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION, type Organisation } from "@/lib/organisations";
import { query } from "./db.server";
import { checkStoredFilter, unknownValues } from "./stored-filters.server";

/** The two lists a filter can be kept of, as their features define them, in small. */
const POLITICIANS = defineStaffList({
  name: "politicians",
  path: "/staff/politicians/people",
  params: { q: "one", house: "one", party: "many", flag: "many", sort: "one", dir: "one", page: "one" },
  choosing: {
    q: "typed",
    house: ["commons", "lords"],
    party: "loaded",
    flag: (organisation: Organisation) => [organisation.slug],
  },
});
const SUPPORTERS = defineStaffList({
  name: "supporters",
  path: "/staff/supporters/people",
  params: { q: "one", contact: "many", event: "many", sort: "one" },
  choosing: { q: "typed", contact: "loaded", event: "loaded" },
});

const AT = "2026-11-03T10:00:00.000Z";

describe("checkStoredFilter", () => {
  it("reads back a stored filter", () => {
    const filter = { list: "politicians", params: { house: "commons", party: ["A", "B"] } };
    expect(checkStoredFilter(POLITICIANS, filter)).toEqual(filter);
    const theirs = { list: "supporters", params: { event: ["evt-1", "!evt-2"] } };
    expect(checkStoredFilter(SUPPORTERS, theirs)).toEqual(theirs);
  });

  it.each([
    ["nothing", null],
    ["a string", "house=commons"],
    ["another list", { list: "letters", params: {} }],
    ["no parameters", { list: "politicians" }],
    ["parameters that are null", { list: "politicians", params: null }],
    ["a parameter of another list", { list: "politicians", params: { event: "evt-1" } }],
    ["a value that isn't text", { list: "politicians", params: { house: 1 } }],
    ["a list with a number in it", { list: "politicians", params: { party: ["Labour", 2] } }],
    ["the other list's filter", { list: "supporters", params: {} }],
    ["ticks that aren't an object", { list: "politicians", params: {}, picked: "1" }],
    ["ticks that are null", { list: "politicians", params: {}, picked: null }],
    ["ticks that aren't IDs", { list: "politicians", params: {}, picked: { ids: [1, 0] } }],
    ["ticks with no IDs", { list: "politicians", params: {}, picked: {} }],
    ["a group that isn't an object", { list: "politicians", params: {}, picked: { ids: [1], from: "x" } }],
    [
      "a group of another list's parameters",
      { list: "politicians", params: {}, picked: { ids: [1], from: { params: { event: "e" }, at: AT, found: [1] } } },
    ],
    [
      "a group found at no time",
      { list: "politicians", params: {}, picked: { ids: [1], from: { params: {}, at: "soon", found: [1] } } },
    ],
    [
      "a group with no time",
      { list: "politicians", params: {}, picked: { ids: [1], from: { params: {}, found: [1] } } },
    ],
    [
      "a group that found what aren't IDs",
      { list: "politicians", params: {}, picked: { ids: [1], from: { params: {}, at: AT, found: ["1"] } } },
    ],
  ])("refuses %s", (_, value) => {
    expect(checkStoredFilter(POLITICIANS, value)).toBeUndefined();
  });

  it("reads back ticks, and the group they were ticked from, keeping only its parameters that choose who", () => {
    expect(checkStoredFilter(POLITICIANS, { list: "politicians", params: {}, picked: { ids: [] } })).toEqual({
      list: "politicians",
      params: {},
      picked: { ids: [] },
    });
    expect(
      checkStoredFilter(POLITICIANS, {
        list: "politicians",
        params: {},
        picked: { ids: [1, 2], from: { params: { house: "commons", q: "" }, at: AT, found: [1, 3] } },
      }),
    ).toEqual({
      list: "politicians",
      params: {},
      picked: { ids: [1, 2], from: { params: { house: "commons" }, at: AT, found: [1, 3] } },
    });
  });
});

describe("unknownValues", () => {
  it("names each value the organisation doesn't have, left out or not, and takes any words typed", () => {
    const loaded = { party: ["Labour"] };
    const check = (params: Record<string, string | string[]>, organisation = PAUSEAI_UK_ORGANISATION) =>
      unknownValues(POLITICIANS, params, organisation, loaded);
    expect(check({ q: "anything at all", house: "lords", party: ["Labour", "!Labour"], flag: "pauseai-uk" })).toEqual(
      [],
    );
    expect(check({ party: ["Gone Party", "!Old Party", "Labour"], house: "moon" })).toEqual([
      "party=Gone Party",
      "party=!Old Party",
      "house=moon",
    ]);
    // A value of the organisation's own is another's to have.
    expect(check({ flag: "pauseai-uk" }, TREATY_ORGANISATION)).toEqual(["flag=pauseai-uk"]);
    // Only what chooses who is looked at.
    expect(check({ sort: "sideways", page: "x" })).toEqual([]);
  });
});

describeWithDatabase("migration 0059_filters_by_nation", MAKES_DATABASES, () => {
  const db = useDatabaseUpTo("0058");

  it("renames a saved filter's country to nation, leaving the rest of it and filters without one", async () => {
    await query(
      `INSERT INTO mailings (title, audience, channel, provider, topic, filter, body, created_by, sent_from, from_name, due_at, state)
       SELECT title, 'politicians', 'email', 'gmail', NULL, filter::jsonb, '{}', 'jo@pauseai.uk', 'jo@pauseai.uk', 'PauseAI UK', now(), 'draft'
       FROM (VALUES ('Scotland', '{"list": "politicians", "params": {"country": ["!scotland"], "party": "Green"}}'),
                    ('Greens', '{"list": "politicians", "params": {"party": "Green"}}')) v (title, filter)`,
    );

    expect(migrate(db.url, { appliedUpTo: "0058" })).toContain("0059_filters_by_nation");

    expect(
      await query("SELECT title, filter FROM mailings WHERE title IN ('Greens', 'Scotland') ORDER BY title"),
    ).toEqual([
      { title: "Greens", filter: { list: "politicians", params: { party: "Green" } } },
      { title: "Scotland", filter: { list: "politicians", params: { nation: ["!scotland"], party: "Green" } } },
    ]);
  });
});
