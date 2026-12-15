import { describe, expect, it } from "vitest";
import { clearedPath, defineStaffList } from "./staff-lists";
import { PAUSEAI_UK_ORGANISATION, type Organisation } from "./organisations";

describe("a staff list's definition", () => {
  const list = defineStaffList({
    path: "/staff/things",
    params: { q: "one", tag: "many", tab: "one", sort: "one", dir: "one", page: "one" },
    choosing: { q: "typed", tag: (organisation: Organisation) => [organisation.slug, "shared"] },
    kept: ["tab"],
    sorts: { columns: { name: "asc", added: "desc" }, fallback: "added" },
  });

  it("reads its URL, a blank for what's missing and every value of one that repeats", () => {
    expect(list.read({ q: ["first", "second"], tag: "a", page: "2", other: "x" })).toEqual({
      q: "first",
      tag: ["a"],
      tab: "",
      sort: "",
      dir: "",
      page: "2",
    });
    expect(list.read({}).tag).toEqual([]);
  });

  it("sorts by a column it has, or its fallback, each in its natural direction unless the URL says", () => {
    expect(list.sort({ sort: "name", dir: "" })).toEqual({ key: "name", dir: "asc" });
    expect(list.sort({ sort: "name", dir: "desc" })).toEqual({ key: "name", dir: "desc" });
    expect(list.sort({ sort: "nonsense" })).toEqual({ key: "added", dir: "desc" });
    expect(list.columns).toEqual({ name: "asc", added: "desc" });
  });

  it("says once what each parameter that chooses can be, at an organisation or any", () => {
    expect(list.choosing).toEqual(["q", "tag"]);
    expect(list.valuesAt("q", PAUSEAI_UK_ORGANISATION)).toBe("typed");
    expect(list.valuesAt("tag", PAUSEAI_UK_ORGANISATION)).toEqual(["pauseai-uk", "shared"]);
    expect(list.listedAt("tag", PAUSEAI_UK_ORGANISATION)).toEqual(["pauseai-uk", "shared"]);
    expect(list.valuesAnywhere("tag")).toEqual(["pauseai-uk", "shared", "ai-treaty-now"]);
    // Only one of a list of values has values anywhere, which the types hold to.
    expect(() => list.valuesAnywhere("q" as "tag")).toThrow("The list's q has no list of values");
  });

  it("keeps in a saved filter its tab, what it shows, and its sort", () => {
    expect(list.saved).toEqual(["tab", "q", "tag", "sort", "dir"]);
  });

  it("has no columns, nothing chosen, nothing kept and no name, when its definition gives none", () => {
    const bare = defineStaffList({ path: "/staff/bare", params: { sort: "one", dir: "one" } });
    expect(bare.columns).toEqual({});
    expect(bare.choosing).toEqual([]);
    expect(bare.saved).toEqual(["sort", "dir"]);
    expect(bare.name).toBeUndefined();
  });

  it("has the name its filters are kept under, when its definition gives one", () => {
    expect(defineStaffList({ name: "things", path: "/staff/things", params: {} }).name).toBe("things");
  });

  it("clears to its URL with only what's kept, and has nothing to clear with no search, filter or saved filter on", () => {
    expect(clearedPath(list, { tab: "old", sort: "name", page: "2" }, ["tab"])).toBeUndefined();
    expect(clearedPath(list, { q: "ann", tag: ["a", "b"], tab: "old", sort: "name" }, ["tab"])).toBe(
      "/staff/things?tab=old",
    );
    expect(clearedPath(list, { tag: ["a"] })).toBe("/staff/things");
    // A saved filter that's loaded is one to clear, even one that filters by nothing.
    expect(clearedPath(list, { saved: "7" }, ["tab"])).toBe("/staff/things");
    // What's kept isn't a filter that's on, though the list counts it as choosing what it shows.
    expect(clearedPath({ path: "/staff/things", choosing: ["q", "tab"] }, { tab: "old" }, ["tab"])).toBeUndefined();
  });
});
