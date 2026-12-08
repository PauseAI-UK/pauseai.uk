import { describe, expect, it } from "vitest";
import {
  canOpen,
  canOpenSql,
  eventHref,
  EVERY_PERMISSION,
  isAdmin,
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
  it("shows each section with only the parts the ticks open, and hides an empty one", () => {
    expect(parts(["outreach/press", "politicians/asks"])).toEqual([
      ["politicians", ["politicians/asks"]],
      ["outreach", ["outreach/press"]],
    ]);
    expect(parts(["outreach", "supporters/waiting-room"])).toEqual([
      ["supporters", ["supporters/waiting-room"]],
      ["outreach", ["outreach/events", "outreach/conferences", "outreach/press"]],
    ]);
    // Every section ticked opens every part.
    expect(partsFor(["admin", "outreach", "politicians", "supporters"])).toEqual(STAFF_PARTS);
    expect(parts([])).toEqual([]);
  });
});

describe("canOpen", () => {
  it("opens a part to those with it ticked, or its section", () => {
    expect(canOpen([], "outreach/press")).toBe(false);
    expect(canOpen(["outreach/press"], "outreach/press")).toBe(true);
    expect(canOpen(["outreach"], "outreach/press")).toBe(true);
    expect(canOpen(["outreach/events"], "outreach/press")).toBe(false);
    expect(canOpen(["supporters"], "admin/errors")).toBe(false);
  });

  it("asks the same in SQL, of a column and a part's expression", () => {
    expect(canOpenSql("a.permissions", "k.part")).toBe(
      "(a.permissions && ARRAY[k.part, split_part(k.part, '/', 1)]::text[])",
    );
  });

  it("counts as an admin whoever can open Staff accounts", () => {
    expect(isAdmin(["admin"])).toBe(true);
    expect(isAdmin(["admin/accounts"])).toBe(true);
    expect(isAdmin(["admin/errors", "supporters"])).toBe(false);
  });

  it("lists every section and part, each section before its parts", () => {
    expect(EVERY_PERMISSION.slice(0, 3)).toEqual(["supporters", "supporters/people", "supporters/campaigns"]);
    expect(EVERY_PERMISSION).toHaveLength(STAFF_PARTS.length + 4);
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
