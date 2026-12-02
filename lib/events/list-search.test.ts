import { describe, expect, it } from "vitest";
import { EVENTS_LIST, eventsSearch } from "./list-search";

describe("eventsSearch", () => {
  const blank = {
    when: "",
    q: "",
    owner: [],
    tag: [],
    place: [],
    mark: [],
    held: "",
    group: "",
    sort: "",
    dir: "",
    page: "",
    saved: "",
  };
  const none = {
    search: undefined,
    owner: undefined,
    tag: undefined,
    place: undefined,
    removed: false,
    not: undefined,
    page: 1,
  };
  it("reads the date filter, only a window of the dashboard's", () => {
    expect(eventsSearch({ when: "past", held: "30" }).filter.heldDays).toBe(30);
    expect(eventsSearch({ held: "31" }).filter.heldDays).toBeUndefined();
  });

  it("is the Future tab, soonest first, with those taken off Luma left out, nothing chosen; and Past, latest first", () => {
    expect(eventsSearch({})).toEqual({
      ...blank,
      filter: { ...none, tab: "future", sort: { key: "start", dir: "asc" } },
    });
    expect(eventsSearch({ when: "past" }).filter).toEqual({
      ...none,
      tab: "past",
      sort: { key: "start", dir: "desc" },
    });
    expect(eventsSearch({ when: "someday" }).filter.tab).toBe("future");
    // Only the mark "removed" finds those taken off Luma; a mark it doesn't know finds nothing more.
    expect(eventsSearch({ mark: "no" }).filter).toMatchObject({ removed: false, mark: undefined });
  });

  it("groups by owner or by tag, on either tab, from group or else view, and not by anything else", () => {
    expect(eventsSearch({ group: "owner" })).toMatchObject({ group: "owner", filter: { group: "owner" } });
    expect(eventsSearch({ when: "past", group: "tag" }).filter).toMatchObject({ tab: "past", group: "tag" });
    expect(eventsSearch({ view: "tag" })).toMatchObject({ group: "tag", filter: { group: "tag" } });
    expect(eventsSearch({ group: "owner", view: "tag" }).filter.group).toBe("owner");
    expect(eventsSearch({ group: "city" })).toMatchObject({ group: "", filter: { group: undefined } });
  });

  it("reads each filter as typed and as applied, a repeated one as a list, its values marked ! left out", () => {
    const all = eventsSearch({
      when: "past",
      q: " social ",
      owner: ["none", "!jo@pauseai.uk"],
      tag: "London",
      place: ["!online"],
      mark: ["removed", "private", "!approval", "!removed"],
      sort: "going",
      dir: "asc",
      page: "2",
    });
    expect(all.owner).toEqual(["none", "!jo@pauseai.uk"]);
    expect(all.filter).toEqual({
      tab: "past",
      search: "social",
      owner: ["none"],
      tag: ["London"],
      place: undefined,
      // Taken off Luma chooses which list it is, not a mark to find or leave out.
      mark: ["private"],
      removed: true,
      not: { owner: ["jo@pauseai.uk"], place: ["online"], mark: ["approval"] },
      sort: { key: "going", dir: "asc" },
      page: 2,
    });
  });

  it("finds only those taken off Luma, with no other mark to find", () => {
    expect(eventsSearch({ mark: "removed" }).filter).toMatchObject({ removed: true, mark: undefined, not: undefined });
  });
});

it("keeps its tab and grouping in a saved filter, and has no columns of its own, as each tab has its sorts", () => {
  expect(EVENTS_LIST.saved.slice(0, 2)).toEqual(["when", "group"]);
  expect(EVENTS_LIST.columns).toEqual({});
});
