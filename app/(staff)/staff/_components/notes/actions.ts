"use server";

// The notes' Server Actions, a set for a supporter's page and a set for a
// politician's, each checking its own part. Each is a public endpoint, so
// each calls requireStaff() before anything else
// (tests/checks/staff-auth.test.ts).
import { refreshStaff } from "../ui/refresh-staff";
import { refused, type FormResult } from "@/lib/form-result";
import type { NoteUnchanged } from "@/lib/notes/notes";
import { noteEditFrom, noteFrom, ownId } from "@/lib/staff-forms";
import { addNote, deleteNote, editNote, notePart } from "@/lib/notes/records.server";
import { type Staff, requireStaff } from "@/lib/accounts/auth.server";
import type { StaffPartId } from "@/lib/staff-sections";

/**
 * Adds a note, as `staff`, on a page of `part`. Refused for a note that
 * says nothing, or when whoever it's about has gone since the page loaded,
 * which their page, refreshed, says over its not being there. A note about
 * someone the page isn't of is thrown, as a request made up.
 */
async function add(staff: Staff, form: FormData, part: StaffPartId): Promise<FormResult<"blank" | "gone">> {
  const parsed = noteFrom(form);
  if (!parsed.ok) return parsed;
  if (notePart(parsed.target) !== part) throw new Error(`A note's form on a page of ${part} was about someone else`);
  const added = await addNote(parsed.target, parsed.body, staff);
  refreshStaff();
  return added ? { ok: true } : refused("gone");
}

/**
 * Saves a note's new text, as `staff`. Refused for text that says nothing,
 * a note that has gone since the page loaded, or one they can't see, whose
 * page is then shown without it, or one past editing, as after a day.
 */
async function edit(staff: Staff, form: FormData): Promise<FormResult<"blank" | NoteUnchanged>> {
  const parsed = noteEditFrom(form);
  if (!parsed.ok) return parsed;
  const changed = await editNote(parsed.id, parsed.body, staff);
  if (changed === "too-late") return refused("too-late");
  refreshStaff();
  return changed === "gone" ? refused("gone") : { ok: true };
}

/**
 * Deletes a note, as `staff`. Refused for one past deleting. One that has
 * gone already is as deleted as was asked, and its page is shown without it.
 */
async function remove(staff: Staff, form: FormData): Promise<FormResult<"too-late">> {
  const changed = await deleteNote(ownId(form), staff);
  if (changed === "too-late") return refused("too-late");
  refreshStaff();
  return { ok: true };
}

/** The form under the notes on a politician's page: adds one. */
export async function addNoteNow(form: FormData): Promise<FormResult<"blank" | "gone">> {
  return add(await requireStaff("politicians/people"), form, "politicians/people");
}

/** The form under a note on a politician's page that its writer may still change: saves its new text. */
export async function editNoteNow(form: FormData): Promise<FormResult<"blank" | NoteUnchanged>> {
  return edit(await requireStaff("politicians/people"), form);
}

/** The button under a note on a politician's page still young enough, for its writer or an admin: deletes it. */
export async function deleteNoteNow(form: FormData): Promise<FormResult<"too-late">> {
  return remove(await requireStaff("politicians/people"), form);
}

/** The form under the notes on a supporter's page: adds one. */
export async function addSupporterNoteNow(form: FormData): Promise<FormResult<"blank" | "gone">> {
  return add(await requireStaff("supporters/people"), form, "supporters/people");
}

/** The form under a note on a supporter's page that its writer may still change: saves its new text. */
export async function editSupporterNoteNow(form: FormData): Promise<FormResult<"blank" | NoteUnchanged>> {
  return edit(await requireStaff("supporters/people"), form);
}

/** The button under a note on a supporter's page still young enough, for its writer or an admin: deletes it. */
export async function deleteSupporterNoteNow(form: FormData): Promise<FormResult<"too-late">> {
  return remove(await requireStaff("supporters/people"), form);
}
