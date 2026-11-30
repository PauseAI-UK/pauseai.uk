import { describe, expect, it } from "vitest";
import { defineStaffList } from "./staff-lists";
import { storedFilter } from "./stored-filters";

/** The two lists a filter can be kept of, as their features define them, in small. */
const POLITICIANS = defineStaffList({
  name: "politicians",
  path: "/staff/politicians",
  needs: "account",
  params: { q: "one", house: "one", party: "many", flag: "many", sort: "one", dir: "one", page: "one" },
  choosing: ["q", "house", "party", "flag"],
});
const SUPPORTERS = defineStaffList({
  name: "supporters",
  path: "/staff/supporters",
  needs: "supporters",
  params: { q: "one", contact: "many", event: "many", sort: "one" },
  choosing: ["q", "contact", "event"],
});

describe("storedFilter", () => {
  it("keeps only who the list shows, without the sort, the page or blanks; a list where it repeats", () => {
    expect(
      storedFilter(POLITICIANS, {
        q: "dummy",
        house: "",
        party: ["Labour", "!Green"],
        flag: ["important"],
        sort: "name",
        dir: "desc",
        page: "2",
        other: "x",
      }),
    ).toEqual({ list: "politicians", params: { q: "dummy", party: ["Labour", "!Green"], flag: "important" } });
    expect(storedFilter(SUPPORTERS, { contact: "email:events:yes", sort: "name" })).toEqual({
      list: "supporters",
      params: { contact: "email:events:yes" },
    });
  });
});
