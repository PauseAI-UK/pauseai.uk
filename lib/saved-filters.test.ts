import { describe, expect, it } from "vitest";
import {
  carriedParams,
  choosingParams,
  sameParams,
  savedFilterHref,
  savedFilterId,
  savedParams,
  urlParams,
  withoutValues,
} from "./saved-filters";
import { defineStaffList } from "./staff-lists";

/** A list that keeps its tab in a saved filter, and one that keeps only what it shows. */
const EVENTS = defineStaffList({
  name: "events",
  path: "/staff/outreach/events",
  params: { when: "one", q: "one", owner: "many", tag: "many", removed: "one", sort: "one", dir: "one", saved: "one" },
  choosing: { q: "typed", owner: "loaded", tag: "loaded", removed: ["yes"] },
  kept: ["when"],
});
const POLITICIANS = defineStaffList({
  name: "politicians",
  path: "/staff/politicians/people",
  params: {
    q: "one",
    house: "one",
    status: "one",
    party: "many",
    sort: "one",
    dir: "one",
    page: "one",
    mailing: "one",
    tab: "one",
    saved: "one",
  },
  choosing: { q: "typed", house: ["commons", "lords"], status: ["any"], party: "loaded" },
  sorts: { columns: { name: "asc" }, fallback: "name" },
});

describe("savedParams", () => {
  it("keeps a list's filters, its tab and its sort, without blanks; a list where one repeats", () => {
    expect(
      savedParams(POLITICIANS, {
        q: "dummy",
        house: "commons",
        party: ["Labour", "!Green"],
        status: "",
        sort: "name",
        dir: "desc",
        page: "3",
        mailing: "12",
        tab: "ticked",
        saved: "4",
      }),
    ).toEqual({ q: "dummy", house: "commons", party: ["Labour", "!Green"], sort: "name", dir: "desc" });
    expect(
      savedParams(EVENTS, { when: "past", owner: "!a@pauseai.uk", removed: "yes", sort: "name", saved: "1" }),
    ).toEqual({
      when: "past",
      owner: "!a@pauseai.uk",
      removed: "yes",
      sort: "name",
    });
  });
});

describe("choosingParams", () => {
  it("leaves out the sort, and the events list's tab", () => {
    expect(choosingParams(EVENTS, { when: "past", tag: "Talk", sort: "name", dir: "asc" })).toEqual({ tag: "Talk" });
    expect(choosingParams(POLITICIANS, { house: "lords", sort: "name" })).toEqual({ house: "lords" });
  });
});

describe("carriedParams", () => {
  it("is only who a mailing is being chosen for", () => {
    expect(carriedParams({ mailing: "12", tab: "pasted", q: "x" })).toEqual({ mailing: "12" });
  });

  it("is only who a message is being chosen for", () => {
    expect(carriedParams({ broadcast: "7", contact: "email", why: "erased" })).toEqual({ broadcast: "7" });
  });
});

describe("sameParams", () => {
  it("ignores order and blanks", () => {
    expect(sameParams({ party: ["a", "b"], q: "" }, { party: ["b", "a"], sort: [] })).toBe(true);
    expect(sameParams({ party: "a" }, { party: ["a"] })).toBe(true);
  });

  it("sees a value more, or a different one", () => {
    expect(sameParams({ party: ["a", "b"] }, { party: "a" })).toBe(false);
    expect(sameParams({ party: "a" }, {})).toBe(false);
    expect(sameParams({}, { party: "a" })).toBe(false);
  });
});

describe("withoutValues", () => {
  it("takes out those named, keeping the rest and those left out by a mark of their own", () => {
    expect(withoutValues({ party: ["a", "!b", "c"], q: "a", none: undefined }, ["party=a", "party=!b"])).toEqual({
      party: ["c"],
      q: ["a"],
      none: [],
    });
  });
});

describe("savedFilterHref", () => {
  it("is the list's page with the filter and its ID", () => {
    expect(savedFilterHref("/staff/outreach/events", 7, { when: "past" }, {})).toBe(
      "/staff/outreach/events?when=past&saved=7",
    );
  });

  it("keeps what's carried", () => {
    expect(savedFilterHref("/staff/politicians/people", 7, { party: ["a", "b"] }, { mailing: "12" })).toBe(
      "/staff/politicians/people?party=a&party=b&mailing=12&saved=7",
    );
  });
});

describe("savedFilterId", () => {
  it("is a whole number above nought that's safe to send to the database", () => {
    expect(savedFilterId("12")).toBe(12);
    expect(savedFilterId(["12", "13"])).toBe(12);
    for (const not of [undefined, "", "0", "1x", "-1", "99999999999999999999"]) {
      expect(savedFilterId(not)).toBeUndefined();
    }
  });
});

describe("urlParams", () => {
  it("reads a URL's parameters, each as a list", () => {
    expect(urlParams("/staff/politicians/people?party=a&party=b&q=x%20y")).toEqual({ party: ["a", "b"], q: ["x y"] });
    expect(urlParams("/staff/politicians/people")).toEqual({});
  });
});
