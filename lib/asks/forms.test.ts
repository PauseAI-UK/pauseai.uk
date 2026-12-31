import { staffHref } from "@/lib/staff-links";
import { describe, expect, it } from "vitest";
import { askFormSearch, askFrom, statusFrom } from "./forms";

function form(fields: Record<string, string | Blob>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe("askFormSearch", () => {
  it("goes back to a staff page given, else the asks page, and says how the last save went", () => {
    expect(askFormSearch({ back: staffHref.mailing(4), notice: "added" })).toEqual({
      back: staffHref.mailing(4),
      notice: "added",
    });
    expect(askFormSearch({ back: "https://evil.example" })).toEqual({ back: staffHref.asks, notice: null });
    expect(askFormSearch({ notice: "nonsense" }).notice).toBeNull();
  });
});

describe("askFrom", () => {
  it("reads an ask's title, kind, date and link", () => {
    const data = form({
      title: " Winter reception ",
      kind: "event",
      date: "2026-12-09",
      url: "https://luma.com/winter",
    });
    expect(askFrom(data)).toEqual({
      title: "Winter reception",
      kind: "event",
      date: "2026-12-09",
      url: "https://luma.com/winter",
    });
    expect(askFrom(form({ title: "Letter", kind: "letter", date: "2026-11-01" }))).toMatchObject({ url: null });
  });

  it("throws on one without a title, or with a link that isn't a whole https one, which the form's Save won't send", () => {
    const dated = { kind: "event", date: "2026-12-09" };
    expect(() => askFrom(form({ ...dated, title: " " }))).toThrow("without its title");
    expect(() => askFrom(form({ ...dated, title: "A", url: "http://example.org" }))).toThrow("isn't a whole one");
    expect(() => askFrom(form({ ...dated, title: "A", url: "/events" }))).toThrow("isn't a whole one");
  });

  it("throws on a kind it doesn't know, or no date or one that isn't one, which the form fills in itself", () => {
    expect(() => askFrom(form({ title: "A", kind: "petition" }))).toThrow("without its kind");
    expect(() => askFrom(form({ title: "A", kind: "toString" }))).toThrow("without its kind");
    expect(() => askFrom(form({ title: "A" }))).toThrow("without its kind");
    expect(() => askFrom(form({ title: "A", kind: "event" }))).toThrow("without a date");
    expect(() => askFrom(form({ title: "A", kind: "event", date: "9 Dec" }))).toThrow("one that isn't one");
    expect(() => askFrom(form({ title: "A", kind: "event", date: "2026-13-45" }))).toThrow("one that isn't one");
  });
});

describe("statusFrom", () => {
  const base = { politicianId: "4", ask: "frontier-ai-letter", status: "signed", note: " At the march " };

  it("reads the form: the status and its note, or blank to clear it", () => {
    expect(statusFrom(form(base))).toEqual({
      ok: true,
      politicianId: 4,
      ask: "frontier-ai-letter",
      status: "signed",
      note: "At the march",
    });
    expect(statusFrom(form({ ...base, status: "" }))).toMatchObject({ status: null });
    // That they were asked, which either kind of ask allows.
    expect(statusFrom(form({ ...base, status: "invited" }))).toMatchObject({ status: "invited" });
  });

  it("refuses a note that's blank, which is typed", () => {
    expect(statusFrom(form({ ...base, note: " " }))).toEqual({ ok: false, reason: "blank" });
    expect(statusFrom(form({ politicianId: "4", ask: "frontier-ai-letter", status: "signed" }))).toEqual({
      ok: false,
      reason: "blank",
    });
  });

  it("throws on an unknown politician or status, no ask, or an ask an import fills, which the form fills in itself", () => {
    expect(() => statusFrom(form({ ...base, politicianId: "x" }))).toThrow(`"politicianId" isn't a row's ID`);
    expect(() => statusFrom(form({ ...base, status: "maybe" }))).toThrow("a status no ask allows");
    expect(() => statusFrom(form({ ...base, ask: "" }))).toThrow(`without its "ask"`);
    // ControlAI's letter is set from its PDF, never by hand.
    expect(() => statusFrom(form({ ...base, ask: "controlai-letter" }))).toThrow("an ask an import fills");
  });

  it("takes an ask staff added, whether it exists being the database's to say", () => {
    expect(statusFrom(form({ ...base, ask: "giant-pause-button-oct-2026" }))).toMatchObject({
      ask: "giant-pause-button-oct-2026",
    });
  });
});
