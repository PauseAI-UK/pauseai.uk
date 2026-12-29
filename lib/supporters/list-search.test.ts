import { describe, expect, it } from "vitest";
import { savedParams } from "@/lib/saved-filters";
import { supportersSearch } from "./list-search";
import { SUPPORTERS_LIST } from "./supporters-list";

describe("supportersSearch", () => {
  const blank = {
    q: "",
    activity: [],
    contact: [],
    event: [],
    campaign: "",
    wrote: "",
    nation: [],
    mp: [],
    near: "",
    within: "",
    first: "",
    registered: "",
    unsubscribed: "",
    sort: "",
    dir: "",
    page: "",
    erased: "",
    broadcast: "",
    why: "",
    saved: "",
  };

  it("reads each filter as typed and as applied, a repeated one as a list, its values marked ! left out", () => {
    expect(supportersSearch({})).toEqual({ ...blank, filter: { sort: "active", dir: "desc", page: 1 } });
    const all = supportersSearch({
      q: " jane ",
      activity: ["registered", "member", "!letter"],
      contact: ["email:events:unsubscribed", "!email:newsletter:yes"],
      event: ["evt-1", "evt-2", "!evt-3"],
      campaign: "support-sobel-bill",
      wrote: "no",
      nation: ["wales", "!scotland"],
      mp: ["7", "!8"],
      near: " Leeds ",
      within: "25",
      sort: "name",
      dir: "desc",
      page: "3",
    });
    expect(all.filter).toEqual({
      search: "jane",
      activity: ["registered", "member"],
      contact: [{ way: "email", topic: "events", reason: "unsubscribed" }],
      event: ["evt-1", "evt-2"],
      campaign: "support-sobel-bill",
      wrote: false,
      region: ["wales"],
      mp: [7],
      near: { text: "Leeds", miles: 25 },
      not: {
        activity: ["letter"],
        contact: [{ way: "email", topic: "newsletter", send: "yes" }],
        event: ["evt-3"],
        region: ["scotland"],
        mp: [8],
      },
      sort: "name",
      dir: "desc",
      page: 3,
    });
    // Any MP is a value of the MP filter of its own, which can be left out too.
    expect(supportersSearch({ mp: ["any", "7"] }).filter).toMatchObject({ mp: [7], hasMp: true });
    expect(supportersSearch({ mp: "!any" }).filter).toMatchObject({ not: { hasMp: true } });
    expect(all.q).toBe(" jane ");
    expect(all.activity).toEqual(["registered", "member", "!letter"]);
    expect(all.contact).toEqual(["email:events:unsubscribed", "!email:newsletter:yes"]);
    // A campaign alone is those who wrote in it; Near alone is within 10 miles.
    expect(supportersSearch({ campaign: "support-sobel-bill", near: "M1" }).filter).toMatchObject({
      wrote: true,
      near: { text: "M1", miles: 10 },
    });
    // The furthest Near reaches: far enough for a country where the next city is hours away.
    expect(supportersSearch({ near: "85004", within: "100" }).filter).toMatchObject({
      near: { text: "85004", miles: 100 },
    });
  });

  it("drops what it doesn't know", () => {
    const bad = supportersSearch({
      activity: ["x", "!x"],
      contact: "x",
      event: "!",
      campaign: "  ",
      wrote: "no",
      nation: "atlantis",
      mp: "x",
      near: "  ",
      within: "7",
      sort: "x",
      page: "0",
    });
    expect(bad.filter).toEqual({ sort: "active", dir: "desc", page: 1 });
    // Any campaign, as staff make them; one there's no such campaign for finds no one who wrote in it.
    expect(supportersSearch({ campaign: "made-by-staff" }).filter).toMatchObject({
      campaign: "made-by-staff",
      wrote: true,
    });
    expect(supportersSearch({ sort: "first" }).filter).toMatchObject({ sort: "first" });
  });
});

it("keeps in a saved filter what chooses who, a place with its distance, and not what an erasure left in the URL", () => {
  expect(
    savedParams(SUPPORTERS_LIST, { near: "Leeds", within: "25", q: "jo", erased: "1", why: "mail", page: "2" }),
  ).toEqual({ near: "Leeds", within: "25", q: "jo" });
});
