import { staffHref } from "@/lib/staff-links";
import { describe, expect, it } from "vitest";
import { defineStaffList } from "./staff-lists";
import { storedFilter } from "./stored-filters";

/** The two lists a filter can be kept of, as their features define them, in small. */
const POLITICIANS = defineStaffList({
  name: "politicians",
  path: staffHref.politicians,
  params: { q: "one", house: "one", party: "many", flag: "many", sort: "one", dir: "one", page: "one" },
  choosing: { q: "typed", house: ["commons", "lords"], party: "loaded", flag: ["test"] },
});
const SUPPORTERS = defineStaffList({
  name: "supporters",
  path: staffHref.supporters,
  params: { q: "one", contact: "many", event: "many", sort: "one" },
  choosing: { q: "typed", contact: "loaded", event: "loaded" },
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
