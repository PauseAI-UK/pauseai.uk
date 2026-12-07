import { describe, expect, it } from "vitest";
import { SAVED_LISTS } from "@/lib/saved-filters";
import { SAVED, savedFilterPlace, savedListFrom } from "./saved-lists";

function form(fields: Record<string, string | Blob>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe("the lists with saved filters", () => {
  it("has each under the name its definition gives it", () => {
    expect(Object.keys(SAVED)).toEqual([...SAVED_LISTS]);
    expect(SAVED_LISTS.filter((name) => SAVED[name].name !== name)).toEqual([]);
  });
});

describe("a saved filter's form", () => {
  it("is for a list that has them", () => {
    expect(savedListFrom(form({ list: "events" }))).toBe(SAVED.events);
    expect(() => savedListFrom(form({ list: "mailings" }))).toThrow("A saved filter's form came without its list");
    expect(() => savedListFrom(form({}))).toThrow("A saved filter's form came without its list");
  });

  it("names the part each list is in, and the dashboard for no list", () => {
    expect(savedFilterPlace(form({ list: "supporters" }))).toBe("supporters/people");
    expect(savedFilterPlace(form({ list: "politicians" }))).toBe("politicians/people");
    expect(savedFilterPlace(form({ list: "audit-log" }))).toBe("admin/audit-log");
    expect(savedFilterPlace(form({ list: "nonsense" }))).toBe("dashboard");
  });
});
