import { staffHref } from "@/lib/staff-links";
import { describe, expect, it } from "vitest";
import {
  clearedTo,
  filtersPath,
  pageNumber,
  pageParam,
  pagePath,
  pairedValue,
  pairedValues,
  unpaired,
  rowId,
} from "./list-params";

describe("pageNumber", () => {
  it("reads a page from 1, or the first page", () => {
    expect(pageNumber("3")).toBe(3);
    for (const page of ["0", "x", "", undefined]) expect(pageNumber(page)).toBe(1);
  });
});

describe("pageParam", () => {
  it("is the page's number in a list's URL, and nothing for the first", () => {
    expect(pageParam(2)).toEqual({ page: "2" });
    expect(pageParam(1)).toEqual({ page: "" });
  });
});

describe("filtersPath", () => {
  it("keeps the filters given, with the changes, and leaves out the blank ones", () => {
    expect(filtersPath(staffHref.politicians, { q: "jo", house: "lords", party: "" }, { house: "" })).toBe(
      `${staffHref.politicians}?q=jo`,
    );
    expect(filtersPath(staffHref.politicians, { q: "jo" }, { status: "any" })).toBe(
      `${staffHref.politicians}?q=jo&status=any`,
    );
    expect(filtersPath(staffHref.politicians, {})).toBe(staffHref.politicians);
  });
});

describe("clearedTo", () => {
  it("is the list's own URL while a search or filter is on, and nothing while none is", () => {
    expect(clearedTo("/staff/things", { q: "", kind: "" })).toBeUndefined();
    expect(clearedTo("/staff/things", { q: "ann", kind: "" })).toBe("/staff/things");
    expect(clearedTo("/staff/things", { q: "", kind: ["hard"] })).toBe("/staff/things");
    expect(clearedTo("/staff/things", { kind: [] })).toBeUndefined();
  });
});

describe("pagePath", () => {
  it("gives the first page at the list's own URL, and any other with its number", () => {
    expect(pagePath(staffHref.auditLog, 1)).toBe(staffHref.auditLog);
    expect(pagePath(staffHref.auditLog, 2)).toBe(`${staffHref.auditLog}?page=2`);
  });
});

describe("pairedValues", () => {
  it("pairs each value with one of the filter's before it, a value not paired with the first", () => {
    expect(pairedValue("letter", "signed")).toBe("letter.signed");
    expect(unpaired("letter.signed")).toEqual({ of: "letter", value: "signed" });
    expect(unpaired("signed")).toEqual({ value: "signed" });
    expect(pairedValues(["letter", "event"], ["signed", "!event.going", "!declined"])).toEqual([
      "letter.signed",
      "!event.going",
      "!letter.declined",
    ]);
  });

  it("drops a value paired with one not chosen, or with nothing, and every value while none is chosen", () => {
    expect(pairedValues(["letter"], ["other.signed", "letter.", "letter.signed"])).toEqual(["letter.signed"]);
    expect(pairedValues([], ["signed"])).toEqual([]);
  });
});

describe("rowId", () => {
  it("reads a whole number, and nothing else", () => {
    expect(rowId("42")).toBe(42);
    expect(rowId("")).toBeUndefined();
    expect(rowId("4x")).toBeUndefined();
    expect(rowId("-4")).toBeUndefined();
  });
});
