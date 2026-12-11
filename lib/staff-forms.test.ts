import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import {
  eraseFrom,
  eventFrom,
  dueAtFrom,
  noteEditFrom,
  noteFrom,
  ownEmail,
  ownId,
  ownText,
  ownWatch,
  savedNameFrom,
  typedText,
  unblockFrom,
} from "./staff-forms";

function form(fields: Record<string, string | Blob>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe("dueAtFrom", () => {
  it("reads a day, an hour and a minute the sending runs at in London, and refuses anything else", () => {
    expect(dueAtFrom(form({ day: "2026-07-03", hour: "14", minute: "33" }), PAUSEAI_UK_ORGANISATION)).toEqual(
      new Date("2026-07-03T13:33:00.000Z"),
    );
    expect(dueAtFrom(form({ day: "3 July", hour: "14", minute: "3" }), PAUSEAI_UK_ORGANISATION)).toBeUndefined();
    expect(dueAtFrom(form({ day: "2026-07-03", hour: "24", minute: "3" }), PAUSEAI_UK_ORGANISATION)).toBeUndefined();
    expect(dueAtFrom(form({ day: "2026-07-03", hour: "14", minute: "30" }), PAUSEAI_UK_ORGANISATION)).toBeUndefined();
    expect(dueAtFrom(form({ day: "2026-07-03", hour: "14" }), PAUSEAI_UK_ORGANISATION)).toBeUndefined();
    expect(dueAtFrom(form({ hour: "14", minute: "3" }), PAUSEAI_UK_ORGANISATION)).toBeUndefined();
  });
});

describe("ownId", () => {
  it("reads a row's ID, a positive whole number, and throws on anything else, as the form fills it in itself", () => {
    expect(ownId(form({ id: " 12 " }))).toBe(12);
    expect(ownId(form({ politicianId: "3" }), "politicianId")).toBe(3);
    for (const id of ["0", "-1", "1.5", "x", ""]) {
      expect(() => ownId(form({ id }))).toThrow(`A form's "id" isn't a row's ID`);
    }
    expect(() => ownId(form({ id: new Blob(["1"]) }))).toThrow(`A form's "id" isn't a row's ID`);
    expect(() => ownId(form({}), "politicianId")).toThrow(`A form's "politicianId" isn't a row's ID`);
  });
});

describe("typedText", () => {
  it("reads what a field holds, trimmed, and blank for one that's missing or a file", () => {
    expect(typedText(form({ name: "  Jane Smith " }), "name")).toBe("Jane Smith");
    expect(typedText(form({}), "name")).toBe("");
    expect(typedText(form({ name: new Blob(["x"]) }), "name")).toBe("");
  });
});

describe("ownText", () => {
  it("reads a field the form fills in itself, trimmed, and throws when it's blank or not there", () => {
    expect(ownText(form({ slug: " winter-reception " }), "slug")).toBe("winter-reception");
    expect(() => ownText(form({ slug: "  " }), "slug")).toThrow(`A form came without its "slug"`);
    expect(() => ownText(form({}), "address")).toThrow(`A form came without its "address"`);
  });
});

describe("unblockFrom", () => {
  it("reads the address, lowercased, and the note", () => {
    expect(unblockFrom(form({ address: " Jo@Example.org ", note: " fixed " }))).toEqual({
      ok: true,
      address: "jo@example.org",
      note: "fixed",
    });
  });

  it("reads a number in international format", () => {
    expect(unblockFrom(form({ address: "+447700900001", note: "fixed" }))).toEqual({
      ok: true,
      address: "+447700900001",
      note: "fixed",
    });
  });

  it("refuses an unblock with no note, which is typed", () => {
    expect(unblockFrom(form({ address: "jo@example.org" }))).toEqual({ ok: false, reason: "blank" });
    expect(unblockFrom(form({ address: "jo@example.org", note: "  " }))).toEqual({ ok: false, reason: "blank" });
  });

  it("throws on anything that isn't an address or a number, which the form fills in itself", () => {
    const not = `"address" isn't an address or a number`;
    expect(() => unblockFrom(form({ address: "nobody", note: "fixed" }))).toThrow(not);
    expect(() => unblockFrom(form({ address: "07700 900001", note: "fixed" }))).toThrow(not);
    expect(() => unblockFrom(form({}))).toThrow(not);
  });
});

describe("ownEmail", () => {
  it("reads whose account a row's form is about, lowercased, and throws on anything that isn't an address", () => {
    expect(ownEmail(form({ email: " Jo@PauseAI.uk " }))).toBe("jo@pauseai.uk");
    expect(() => ownEmail(form({ email: "nobody" }))).toThrow(`A form's "email" isn't an address`);
    expect(() => ownEmail(form({}))).toThrow(`A form's "email" isn't an address`);
  });
});

describe("eraseFrom", () => {
  it("reads the supporter and the reference, trimmed, with the confirmation box ticked", () => {
    expect(eraseFrom(form({ id: "7", reference: " ICO-123 ", confirm: "on" }))).toEqual({
      ok: true,
      id: 7,
      reference: "ICO-123",
    });
  });

  it("refuses a reference that's blank, which is typed", () => {
    expect(eraseFrom(form({ id: "7", reference: "", confirm: "on" }))).toEqual({ ok: false, reason: "blank" });
    expect(eraseFrom(form({ id: "7", reference: "  ", confirm: "on" }))).toEqual({ ok: false, reason: "blank" });
  });

  it("throws without the supporter or the box ticked, which the form fills in itself", () => {
    expect(() => eraseFrom(form({ id: "7", reference: "x" }))).toThrow("without its box ticked");
    expect(() => eraseFrom(form({ id: "x", reference: "x", confirm: "on" }))).toThrow(`"id" isn't a row's ID`);
  });
});

describe("noteFrom and noteEditFrom", () => {
  it("read whom a new note is on and what it says, trimmed, its lines kept", () => {
    expect(noteFrom(form({ supporterId: "3", body: " One\nTwo " }))).toEqual({
      ok: true,
      target: { supporterId: 3 },
      body: "One\nTwo",
    });
    expect(noteFrom(form({ politicianId: "4", body: "Hi" }))).toEqual({
      ok: true,
      target: { politicianId: 4 },
      body: "Hi",
    });
    expect(noteEditFrom(form({ id: "5", body: "Fixed" }))).toEqual({ ok: true, id: 5, body: "Fixed" });
  });

  it("refuse a note saying nothing, which is typed", () => {
    expect(noteFrom(form({ supporterId: "3", body: "  " }))).toEqual({ ok: false, reason: "blank" });
    expect(noteEditFrom(form({ id: "5", body: "" }))).toEqual({ ok: false, reason: "blank" });
  });

  it("throw on a note on no one or on two, or a note that isn't one, which the form fills in itself", () => {
    expect(() => noteFrom(form({ body: "Hi" }))).toThrow("without the one it's about");
    expect(() => noteFrom(form({ supporterId: "3", politicianId: "4", body: "Hi" }))).toThrow(
      "without the one it's about",
    );
    expect(() => noteEditFrom(form({ id: "x", body: "Fixed" }))).toThrow(`"id" isn't a row's ID`);
  });
});

describe("eventFrom", () => {
  it("reads which event, whose address, lowercased, and a link to Google Docs or Drive; blank for neither", () => {
    const doc = "https://docs.google.com/document/d/abc/edit";
    expect(eventFrom(form({ eventId: "evt-1", owner: " Jo@PauseAI.uk ", doc: ` ${doc} ` }))).toEqual({
      eventId: "evt-1",
      owner: "jo@pauseai.uk",
      doc,
    });
    expect(eventFrom(form({ eventId: "evt-1", doc: "https://drive.google.com/file/d/abc" }))).toEqual({
      eventId: "evt-1",
      owner: null,
      doc: "https://drive.google.com/file/d/abc",
    });
    expect(eventFrom(form({ eventId: "evt-1", owner: "", doc: "" }))).toEqual({
      eventId: "evt-1",
      owner: null,
      doc: null,
    });
  });

  it("throws on a form with no event, or a link anywhere else, which its doc box's pattern never sends", () => {
    expect(() => eventFrom(form({ owner: "jo@pauseai.uk" }))).toThrow(`without its "eventId"`);
    const elsewhere = "a link that isn't to Google Docs or Drive";
    expect(() => eventFrom(form({ eventId: "evt-1", doc: "https://example.com/docs.google.com/" }))).toThrow(elsewhere);
    expect(() => eventFrom(form({ eventId: "evt-1", doc: "http://docs.google.com/document/d/abc" }))).toThrow(
      elsewhere,
    );
  });
});

describe("a saved filter's form", () => {
  it("gives a name on one line", () => {
    expect(savedNameFrom(form({ name: "  Labour\n  or   Green " }))).toBe("Labour or Green");
    expect(savedNameFrom(form({}))).toBe("");
  });
});

describe("ownWatch", () => {
  it("reads whether a Watch button's form starts watching or stops, and throws on anything else", () => {
    expect(ownWatch(form({ watch: "on" }))).toBe(true);
    expect(ownWatch(form({ watch: "off" }))).toBe(false);
    expect(() => ownWatch(form({ watch: "yes" }))).toThrow(`A Watch button's form came without "watch"`);
    expect(() => ownWatch(form({}))).toThrow(`A Watch button's form came without "watch"`);
  });
});
