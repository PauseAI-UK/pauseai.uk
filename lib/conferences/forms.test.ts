import { describe, expect, it } from "vitest";
import { conferenceFrom, conferenceSlugFrom } from "./forms";

/** A form with `fields`, each a value or several. */
function form(fields: Record<string, string | string[] | File>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const one of [value].flat()) data.append(name, one);
  }
  return data;
}

describe("conferenceFrom", () => {
  it("reads the name, with the nights in order and the events, each once", () => {
    expect(
      conferenceFrom(
        form({
          name: "  PauseCon 2027 ",
          nights: ["2027-02-27", "2027-02-26", "2027-02-27"],
          events: ["evt-sunday", "evt-saturday", "evt-sunday"],
        }),
      ),
    ).toEqual({
      ok: true,
      fields: { name: "PauseCon 2027", nights: ["2027-02-26", "2027-02-27"], events: ["evt-sunday", "evt-saturday"] },
    });
    expect(conferenceFrom(form({ name: "PauseCon" }))).toEqual({
      ok: true,
      fields: { name: "PauseCon", nights: [], events: [] },
    });
  });

  it("refuses a blank name, which staff typed", () => {
    expect(conferenceFrom(form({ name: "  " }))).toEqual({ ok: false, reason: "no-name" });
  });

  it("throws on a night or an event its own tick boxes never send", () => {
    expect(() => conferenceFrom(form({ name: "PauseCon", nights: "tomorrow" }))).toThrow();
    expect(() => conferenceFrom(form({ name: "PauseCon", events: new File(["x"], "x.txt") }))).toThrow();
  });
});

describe("conferenceSlugFrom", () => {
  it("reads the slug typed, in lower case, and refuses one that can't be one", () => {
    expect(conferenceSlugFrom(form({ slug: " PauseCon-2027 " }))).toEqual({ ok: true, slug: "pausecon-2027" });
    expect(conferenceSlugFrom(form({ slug: "pause con" }))).toEqual({ ok: false, reason: "bad-slug" });
    expect(conferenceSlugFrom(form({ slug: "new" }))).toEqual({ ok: false, reason: "bad-slug" });
    expect(conferenceSlugFrom(form({}))).toEqual({ ok: false, reason: "bad-slug" });
  });
});
