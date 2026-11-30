import { describe, expect, it } from "vitest";
import { politiciansSearch } from "./list-search";

/** An ask, by its slug. */
const BILL = "controlai-letter";

describe("politiciansSearch", () => {
  it("keeps what was typed, and filters by it, a repeated filter by any of its values and none of those marked !", () => {
    const typed = {
      q: "Jo",
      house: "lords",
      status: "retired",
      party: ["Crossbench", "Labour", "!Reform UK"],
      flag: ["important", "removed", "!connection"],
      nation: ["wales", "!scotland"],
      email: ["none", "blocked", "!yes"],
      ask: [BILL],
      answer: [`${BILL}.signed`],
      mailed: ["deepmind-letter", "!frontier-ai-letter"],
      sort: "party",
      dir: "desc",
      page: "3",
      mailing: "12",
    };
    expect(politiciansSearch(typed)).toEqual({
      ...typed,
      tab: "",
      agreed: "",
      saved: "",
      filter: {
        search: "Jo",
        house: "lords",
        status: "retired",
        party: ["Crossbench", "Labour"],
        // "removed" was a marker once: an old link keeps working without it.
        flags: ["important"],
        country: ["wales"],
        email: ["none", "blocked"],
        mailed: ["deepmind-letter"],
        asks: [{ ask: BILL, answer: ["signed"] }],
        not: {
          party: ["Reform UK"],
          flags: ["connection", "test"],
          country: ["scotland"],
          email: ["yes"],
          mailed: ["frontier-ai-letter"],
        },
        sort: { key: "party", dir: "desc" },
        page: 3,
      },
    });
    // Each ask has its own answers, found or left out; one not paired with an ask is the first's, as an old link has
    // it; an ask chosen twice is one.
    const asks = politiciansSearch({
      ask: [BILL, "frontier-ai-letter", BILL],
      answer: ["invited", "!frontier-ai-letter.signed", `!${BILL}.declined`],
    });
    expect(asks.answer).toEqual([`${BILL}.invited`, "!frontier-ai-letter.signed", `!${BILL}.declined`]);
    expect(asks.filter.asks).toEqual([
      { ask: BILL, answer: ["invited"], not: ["declined"] },
      { ask: "frontier-ai-letter", not: ["signed"] },
    ]);
    // One of a filter that repeats, as the URL gives it, is a list of one; one that doesn't, given twice, its first.
    const once = politiciansSearch({ party: "Green", q: ["a", "b"] });
    expect(once.party).toEqual(["Green"]);
    expect(once.filter).toMatchObject({ party: ["Green"], search: "a" });
  });

  it("filters by nothing that's blank, missing or unknown", () => {
    const none = {
      search: undefined,
      house: undefined,
      status: "in_office",
      party: undefined,
      flags: undefined,
      country: undefined,
      email: undefined,
      mailed: undefined,
      asks: undefined,
      not: { flags: ["test"] },
      sort: { key: "name", dir: "asc" },
      page: 1,
    };
    const blank = {
      q: "",
      house: "",
      status: "",
      party: [],
      flag: [],
      nation: [],
      email: [],
      ask: [],
      answer: [],
      mailed: [],
      agreed: "",
      sort: "",
      dir: "",
      page: "",
      mailing: "",
      tab: "",
      saved: "",
    };
    expect(politiciansSearch({})).toEqual({ ...blank, filter: none });
    // An answer is to an ask chosen, so without one it's left out, as typed too.
    expect(politiciansSearch({ answer: "invited" })).toEqual({ ...blank, filter: none });
    expect(politiciansSearch({ ask: BILL, answer: ["other-ask.signed", `${BILL}.`] })).toMatchObject({
      answer: [],
      filter: { asks: [{ ask: BILL }] },
    });
    // A draft's ID is a number; the tab is ticked or pasted.
    expect(politiciansSearch({ mailing: "12x", tab: "yes" })).toMatchObject({ mailing: "", tab: "" });
    expect(politiciansSearch({ mailing: "12", tab: "ticked" })).toMatchObject({ mailing: "12", tab: "ticked" });
    const unknown = {
      house: "hogwarts",
      status: "sitting",
      party: ["!"],
      flag: ["other", "!other"],
      nation: ["atlantis"],
      email: ["maybe"],
      sort: "age",
    };
    expect(politiciansSearch(unknown)).toEqual({ ...blank, ...unknown, filter: none });
    // A sort the list doesn't have, with a direction, gives the list by name, A to Z.
    for (const sort of ["letters", "replies"]) {
      expect(politiciansSearch({ sort, dir: "desc" }).filter.sort).toEqual({ key: "name", dir: "asc" });
    }
    expect(politiciansSearch({ sort: "emailsFromThem", dir: "asc" }).filter.sort).toEqual({
      key: "emailsFromThem",
      dir: "asc",
    });
    expect(politiciansSearch({ q: "  " }).filter.search).toBeUndefined();
  });

  it("leaves out the test politicians, unless the Marked filter finds them", () => {
    expect(politiciansSearch({ flag: "test" }).filter).toMatchObject({ flags: ["test"], not: undefined });
    expect(politiciansSearch({ flag: ["important", "test"] }).filter.not).toBeUndefined();
    expect(politiciansSearch({ flag: "!test" }).filter).toMatchObject({ flags: undefined, not: { flags: ["test"] } });
  });

  it("is everyone, in office or not, with any status", () => {
    expect(politiciansSearch({ status: "any" }).filter.status).toBeUndefined();
  });
});
