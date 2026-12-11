import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { addRow, addTestPolitician, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { eraseSupporter } from "@/lib/erasure/erase.server";
import { addNote, deleteNote, editNote, notesOn } from "./records.server";
import { phoneNumber } from "@/lib/phone";

const jo = { email: "jo@pauseai.uk", permissions: ["supporters" as const, "politicians" as const] };
const sam = { email: "sam@pauseai.uk", permissions: ["supporters" as const] };
const admin = { email: "ada@pauseai.uk", permissions: ["supporters" as const, "admin" as const] };
const noSupporters = { email: "kim@pauseai.uk", permissions: ["politicians/people" as const] };

const at = (time: string) => vi.stubEnv("FIXTURE_NOW", time);

/**
 * A supporter with a form entry giving `phone`, kept as the form keeps it, so two with the same mobile number
 * are merged.
 */
async function supporter(phone: string): Promise<number> {
  const { id } = await addRow("supporters", {});
  const entry = await addRow("form_entries", {
    form: "march-2026-11",
    email: `jane${id}@example.com`,
    phone: phoneNumber(phone, "GB"),
  });
  await addRow("supporter_links", {
    supporter_id: id,
    form_entry_id: entry.id,
    matched_value: `jane${id}@example.com`,
  });
  return id;
}

const log = () => query("SELECT actor, action, details FROM audit_log ORDER BY id");

describeWithDatabase("notes", () => {
  useTestDatabase();
  beforeEach(() => at("2026-11-02T09:00:00Z"));
  afterEach(() => vi.unstubAllEnvs());

  it("adds notes on a politician, newest first, at the site's time, and logs whom they're on but not what they say", async () => {
    const politicianId = await addTestPolitician();
    expect(await addNote({ politicianId }, "Met at the fair", noSupporters)).toBe(true);
    at("2026-11-02T10:00:00Z");
    expect(await addNote({ politicianId }, "See https://example.org", jo)).toBe(true);
    expect(await notesOn({ politicianId })).toEqual([
      {
        id: 2,
        body: "See https://example.org",
        writtenBy: "jo@pauseai.uk",
        createdAt: new Date("2026-11-02T10:00:00Z"),
        editedAt: null,
      },
      {
        id: 1,
        body: "Met at the fair",
        writtenBy: "kim@pauseai.uk",
        createdAt: new Date("2026-11-02T09:00:00Z"),
        editedAt: null,
      },
    ]);
    expect(await log()).toEqual([
      { actor: "kim@pauseai.uk", action: "add note", details: { noteId: 1, politicianId } },
      { actor: "jo@pauseai.uk", action: "add note", details: { noteId: 2, politicianId } },
    ]);
    expect(await addNote({ politicianId: politicianId + 1 }, "No one", jo)).toBe(false);
  });

  it("needs Supporters' people for a supporter's notes, and Politicians' for a politician's", async () => {
    const supporterId = await supporter("07700 900001");
    expect(await addNote({ supporterId }, "Keen to flyer", noSupporters)).toBe(false);
    expect(await addNote({ supporterId }, "Keen to flyer", jo)).toBe(true);
    // To someone who can't see supporters, their notes aren't there.
    expect(await editNote(1, "Changed", { ...jo, permissions: [] })).toBe("gone");
    expect(await deleteNote(1, { ...admin, permissions: ["admin"] })).toBe("gone");
    expect((await notesOn({ supporterId })).map((n) => n.body)).toEqual(["Keen to flyer"]);
    const politicianId = await addTestPolitician();
    expect(await addNote({ politicianId }, "Met at the fair", sam)).toBe(false);
    expect(await notesOn({ politicianId })).toEqual([]);
  });

  it("lets the writer edit or delete a note for a day, and an admin delete one for a day too", async () => {
    const supporterId = await supporter("07700 900001");
    await addNote({ supporterId }, "First", jo);
    await addNote({ supporterId }, "Second", jo);
    at("2026-11-03T09:00:00Z");
    expect(await editNote(1, "Someone else's", sam)).toBe("too-late");
    expect(await deleteNote(1, sam)).toBe("too-late");
    expect(await editNote(1, "First, fixed", jo)).toEqual({ supporterId });
    expect(await editNote(99, "No such note", jo)).toBe("gone");
    expect(await deleteNote(99, jo)).toBe("gone");
    expect(await deleteNote(2, admin)).toEqual({ supporterId });
    at("2026-11-03T09:00:01Z");
    expect(await editNote(1, "Too late", jo)).toBe("too-late");
    expect(await deleteNote(1, jo)).toBe("too-late");
    expect(await deleteNote(1, admin)).toBe("too-late");
    expect(await notesOn({ supporterId })).toEqual([
      expect.objectContaining({ id: 1, body: "First, fixed", editedAt: new Date("2026-11-03T09:00:00Z") }),
    ]);
    expect((await log()).slice(2)).toEqual([
      { actor: "jo@pauseai.uk", action: "edit note", details: { noteId: 1, supporterId } },
      { actor: "ada@pauseai.uk", action: "delete note", details: { noteId: 2, supporterId } },
    ]);
  });

  it("deletes a politician's note too, by the target it returns", async () => {
    const politicianId = await addTestPolitician();
    await addNote({ politicianId }, "Note", jo);
    expect(await deleteNote(1, jo)).toEqual({ politicianId });
  });

  it("moves a supporter's notes when they're merged into another, and erases them with the supporter", async () => {
    const older = await supporter("07700 900001");
    const newer = await supporter("+44 7700 900001");
    await addNote({ supporterId: newer }, "On the newer", jo);
    await query("SELECT merge_supporters_by_phone()");
    expect((await notesOn({ supporterId: older })).map((n) => n.body)).toEqual(["On the newer"]);
    await eraseSupporter(older, "ICO-1", "ada@pauseai.uk");
    expect(await query("SELECT count(*)::int AS n FROM notes")).toEqual([{ n: 0 }]);
  });
});
