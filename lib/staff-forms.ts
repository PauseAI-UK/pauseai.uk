// Reads the staff interface's forms (docs/code-structure.md, "Errors"). A
// field a form fills in itself is thrown on when it isn't what the form
// sends; what staff typed that can't be taken is answered as a refusal. A
// form whose reading needs a feature's own values is read in that feature's
// folder (lib/asks/forms.ts, lib/accounts/forms.ts), with these.
import { refused, type FormResult } from "@/lib/form-result";
import type { Organisation } from "@/lib/organisations";
import { staffMoment, SENDING } from "@/lib/staff-time";
import { isInternational } from "@/lib/phone";

/** What a form's field holds, as text without the space around it: blank for none, or for a file. */
export function typedText(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * A positive whole number, such as a row's ID, or none. Kept to this file,
 * so no action can read an ID and carry on without one: an action reads it
 * with ownId.
 */
function idFrom(form: FormData, name = "id"): number | undefined {
  const value = typedText(form, name);
  return /^\d+$/.test(value) && Number(value) > 0 ? Number(value) : undefined;
}

/**
 * A row's ID, which the form fills in itself: thrown when it isn't one, as
 * that's a bug in the form or a request made up, never what staff typed.
 */
export function ownId(form: FormData, name = "id"): number {
  const id = idFrom(form, name);
  if (!id) throw new Error(`A form's "${name}" isn't a row's ID`);
  return id;
}

/**
 * A row's ID or a draft's version, as a component passes it to a Server
 * Action: thrown when it isn't one, as that's a bug in the component or a
 * request made up, never what staff typed. `what` names it, "its ID".
 */
export function ownNumber(value: unknown, what: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) throw new Error(`An action came without ${what}`);
  return value as number;
}

/**
 * A field the form fills in itself with something, such as a slug or an
 * address of a row's: thrown when it's blank, as that's a bug in the form
 * or a request made up.
 */
export function ownText(form: FormData, name: string): string {
  const value = typedText(form, name);
  if (!value) throw new Error(`A form came without its "${name}"`);
  return value;
}

/** Whether a Watch button's form asks to start watching ("on") or to stop ("off"); thrown when it's neither. */
export function ownWatch(form: FormData): boolean {
  const value = form.get("watch");
  if (value !== "on" && value !== "off") throw new Error('A Watch button\'s form came without "watch"');
  return value === "on";
}

/**
 * When a form says something goes: its day, as YYYY-MM-DD, hour and minute,
 * in the organisation's zone, a minute the sending runs at; undefined if any isn't one.
 */
export function dueAtFrom(form: FormData, organisation: Organisation): Date | undefined {
  const day = form.get("day");
  const hour = Number(form.get("hour"));
  const minute = Number(form.get("minute"));
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !(hour >= 0 && hour < 24)) return undefined;
  if (!(SENDING.minutes as readonly number[]).includes(minute)) return undefined;
  return staffMoment(day, hour, minute, organisation);
}

/** A saved filter's name, as typed: one line, or blank. */
export function savedNameFrom(form: FormData): string {
  return typedText(form, "name").replace(/\s+/g, " ");
}

/** A link to a Google Doc, or to anything else in Google Drive: what an event's doc box takes, as its pattern attribute says it. */
export const GOOGLE_DOC_PATTERN = "https://(docs|drive)\\.google\\.com/.*";

export type EventForm = { eventId: string; owner: string | null; doc: string | null };

/**
 * An event's edit form on the events page: which event, by Luma's ID; its
 * owner's address, blank for none chosen; and the link to its Google Doc,
 * blank to clear it. The event is the form's own, and its doc box sends
 * nothing its pattern doesn't fit, so thrown without the event, or with a
 * link anywhere else.
 */
export function eventFrom(form: FormData): EventForm {
  const eventId = ownText(form, "eventId");
  const owner = typedText(form, "owner").toLowerCase();
  const doc = typedText(form, "doc");
  if (doc && !new RegExp(`^${GOOGLE_DOC_PATTERN}$`).test(doc))
    throw new Error("An event's form came with a link that isn't to Google Docs or Drive");
  return { eventId, owner: owner || null, doc: doc || null };
}

export type UnblockForm = { address: string; note: string };

/**
 * Unblocking an address or a number, in international format: which, the
 * form's own, so thrown when it's neither; and the note for the audit log,
 * which is typed, and refused when it's blank.
 */
export function unblockFrom(form: FormData): FormResult<"blank", UnblockForm> {
  const address = typedText(form, "address").toLowerCase();
  if (!(address.includes("@") || isInternational(address)))
    throw new Error(`A form's "address" isn't an address or a number`);
  const note = typedText(form, "note");
  if (!note) return refused("blank");
  return { ok: true, address, note };
}

/**
 * Whose account a row's form is about, which the form fills in itself:
 * thrown when it isn't an address, as that's a bug in the form or a request
 * made up.
 */
export function ownEmail(form: FormData): string {
  const email = typedText(form, "email").toLowerCase();
  if (!email.includes("@")) throw new Error(`A form's "email" isn't an address`);
  return email;
}

export type EraseForm = { id: number; reference: string };

/**
 * The erase form on a supporter's page: whom, and its box ticked, both the
 * form's own, as its button waits for the tick, so thrown without either;
 * and the request's reference, which is typed, and refused when it's blank.
 */
export function eraseFrom(form: FormData): FormResult<"blank", EraseForm> {
  const id = ownId(form);
  if (typedText(form, "confirm") === "") throw new Error("An erase form came without its box ticked");
  const reference = typedText(form, "reference");
  if (!reference) return refused("blank");
  return { ok: true, id, reference };
}

export type NoteForm = { target: { supporterId: number } | { politicianId: number }; body: string };

/**
 * A new note: on whom, by a supporter's or a politician's ID, the form's
 * own, so thrown without one, or with both; and what it says, which is
 * typed, and refused when it's blank.
 */
export function noteFrom(form: FormData): FormResult<"blank", NoteForm> {
  const supporterId = idFrom(form, "supporterId");
  const politicianId = idFrom(form, "politicianId");
  if (!supporterId === !politicianId) throw new Error("A note's form came without the one it's about");
  const body = typedText(form, "body");
  if (!body) return refused("blank");
  return { ok: true, target: supporterId ? { supporterId } : { politicianId: Number(politicianId) }, body };
}

export type NoteEditForm = { id: number; body: string };

/**
 * A note's new text: which note, the form's own, so thrown when it isn't
 * one; and what it says now, which is typed, and refused when it's blank.
 */
export function noteEditFrom(form: FormData): FormResult<"blank", NoteEditForm> {
  const id = ownId(form);
  const body = typedText(form, "body");
  if (!body) return refused("blank");
  return { ok: true, id, body };
}
