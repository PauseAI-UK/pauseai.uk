import { describe, expect, it } from "vitest";
import {
  canOpen,
  canOpenSql,
  eventHref,
  partOf,
  partsFor,
  sectionOf,
  sectionsFor,
  staffPartAt,
  STAFF_PARTS,
} from "./staff-sections";

const parts = (permissions: Parameters<typeof sectionsFor>[0]) =>
  sectionsFor(permissions).map((s) => [s.id, s.parts.map((p) => p.id)]);

describe("sectionsFor", () => {
  it("shows each section with only the parts the permissions open, and hides an empty one", () => {
    const open = [
      [
        "politicians",
        [
          "politicians/people",
          "politicians/asks",
          "politicians/mailings",
          "politicians/correspondence",
          "politicians/addresses-to-fix",
        ],
      ],
      ["outreach", ["outreach/events", "outreach/conferences", "outreach/press"]],
    ];
    expect(parts([])).toEqual([...open, ["admin", ["admin/scheduled-jobs"]]]);
    expect(parts(["supporters"])).toEqual([
      [
        "supporters",
        [
          "supporters/people",
          "supporters/campaigns",
          "supporters/broadcasts",
          "supporters/blocked-addresses",
          "supporters/import-sign-ups",
          "supporters/waiting-room",
        ],
      ],
      ...open,
      ["admin", ["admin/scheduled-jobs"]],
    ]);
    // An admin opens every part.
    expect(partsFor(["admin"])).toEqual(STAFF_PARTS);
  });
});

describe("canOpen", () => {
  it("opens a part that needs nothing to anyone, and one that needs a permission to those with it or admin", () => {
    expect(canOpen([], "outreach/press")).toBe(true);
    expect(canOpen([], "supporters/people")).toBe(false);
    expect(canOpen(["supporters"], "supporters/people")).toBe(true);
    expect(canOpen(["admin"], "supporters/people")).toBe(true);
    expect(canOpen(["supporters"], "admin/errors")).toBe(false);
  });

  it("asks the same in SQL, of a column and a part's expression", () => {
    const sql = canOpenSql("a.permissions", "k.part");
    expect(sql).toContain("k.part = ANY(ARRAY['politicians/people'");
    expect(sql).toContain("'admin' = ANY(a.permissions)");
    expect(sql).toContain("k.part = ANY(ARRAY['supporters/people'");
  });
});

describe("staffPartAt", () => {
  it("finds the part a path is in, by its first two folders", () => {
    expect(staffPartAt("/staff/supporters/people")?.id).toBe("supporters/people");
    expect(staffPartAt("/staff/supporters/people/[id]/erase")?.id).toBe("supporters/people");
    expect(staffPartAt("/staff/supporters/blocked-addresses")?.id).toBe("supporters/blocked-addresses");
    expect(staffPartAt("/staff/supporters/campaigns/letters/[id]")?.id).toBe("supporters/campaigns");
    expect(staffPartAt("/staff/politicians/people/[id]")).toEqual({
      id: "politicians/people",
      href: "/staff/politicians/people",
    });
    expect(staffPartAt("/staff/supporters/peoplex")).toBeUndefined();
    expect(staffPartAt("/staff")).toBeUndefined();
  });
});

describe("partOf and sectionOf", () => {
  it("give a part's entry, and its section", () => {
    expect(partOf("supporters/waiting-room")).toEqual({
      id: "supporters/waiting-room",
      href: "/staff/supporters/waiting-room",
      needs: "supporters",
      added: "2026-11-27",
    });
    expect(sectionOf("outreach/press")).toBe("outreach");
  });
});

describe("eventHref", () => {
  it("is the event's page in Events, its ID made safe for a path", () => {
    expect(eventHref("evt-abc")).toBe("/staff/outreach/events/evt-abc");
    expect(eventHref("a/b")).toBe("/staff/outreach/events/a%2Fb");
  });
});
