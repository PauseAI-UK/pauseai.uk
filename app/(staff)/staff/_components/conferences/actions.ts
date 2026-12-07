"use server";

// The Server Actions of the conferences' staff pages. Each is a public
// endpoint, so each calls requireStaff() before anything else
// (tests/checks/staff-auth.test.ts). Each answers a result
// (lib/form-result.ts) or redirects. What a form fills in itself, such as
// an ID, is thrown on when it isn't that; what staff typed that can't be
// taken, and a conference that's gone, is a reason.
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/accounts/auth.server";
import { conferenceFrom, conferenceSlugFrom } from "@/lib/conferences/forms";
import { createConference, editConference } from "@/lib/conferences/records.server";
import { decideBed } from "@/lib/conferences/beds.server";
import { decidePlace } from "@/lib/conferences/waiting.server";
import { changeWatching } from "@/lib/email/watchers.server";
import { refused, type FormResult } from "@/lib/form-result";
import { ownId, ownText, ownWatch } from "@/lib/staff-forms";
import { refreshStaff } from "../ui/refresh-staff";

const LIST = "/staff/outreach/conferences";

/**
 * New conference: makes it, by its form, and opens its page. Refused
 * without a name, with a slug that can't be one, and with one another
 * conference has.
 */
export async function newConference(form: FormData): Promise<FormResult<"no-name" | "bad-slug" | "slug-taken">> {
  const { email } = await requireStaff("outreach/conferences");
  const read = conferenceFrom(form);
  if (!read.ok) return read;
  const slug = conferenceSlugFrom(form);
  if (!slug.ok) return slug;
  const made = await createConference(slug.slug, read.fields, email);
  if (!made.saved) return refused(made.reason);
  refreshStaff();
  redirect(`${LIST}/${made.id}`);
}

/** Saves a conference, the form's `id`, and goes back to its page. Refused without a name, and for one that's gone. */
export async function saveConference(form: FormData): Promise<FormResult<"no-name" | "gone">> {
  const { email } = await requireStaff("outreach/conferences");
  const id = ownId(form, "id");
  const read = conferenceFrom(form);
  if (!read.ok) return read;
  const result = await editConference(id, read.fields, email);
  refreshStaff();
  if (!result.saved) return refused(result.reason);
  redirect(`${LIST}/${id}`);
}

/**
 * Approve or Decline, beside someone waiting for a place on a conference's
 * page: decides the form's guest's place at its event, one of the form's
 * conference's, by its slug. Thrown on a decision that's neither, which the
 * form fills in itself; refused for a place decided since the page loaded,
 * and when Luma won't take it. A guest is a supporter, so it needs
 * Supporters' people.
 */
export async function decidePlaceNow(form: FormData): Promise<FormResult<"gone" | "luma">> {
  const { email } = await requireStaff("supporters/people");
  const decision = ownText(form, "decision");
  if (decision !== "approved" && decision !== "declined") throw new Error(`Not a decision: ${decision}`);
  const result = await decidePlace(
    ownText(form, "slug"),
    ownText(form, "guest"),
    ownText(form, "event"),
    decision,
    email,
  );
  refreshStaff();
  return result;
}

/**
 * Approve or Decline, beside someone's bed on a conference's review:
 * decides the bed the form's sign-up waits for, by its ID, one of the
 * form's conference's, by its slug. Thrown on a decision that's neither,
 * which the form fills in itself; refused for a bed decided since the page
 * loaded. A sign-up is a supporter's, so it needs Supporters' people.
 */
export async function decideBedNow(form: FormData): Promise<FormResult<"gone" | "no-form">> {
  const { email } = await requireStaff("supporters/people");
  const decision = ownText(form, "decision");
  if (decision !== "approved" && decision !== "declined") throw new Error(`Not a decision: ${decision}`);
  const result = await decideBed(ownText(form, "slug"), ownId(form, "signup"), decision, email);
  refreshStaff();
  return result;
}

/**
 * Watch or Stop watching, on a conference's page: starts or stops the
 * staff member watching the form's conference, by its ID. Refused for one
 * that's gone.
 */
export async function watchConferenceNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("outreach/conferences");
  const there = await changeWatching({ conference: ownId(form) }, email, ownWatch(form));
  refreshStaff();
  return there ? { ok: true } : refused("gone");
}
