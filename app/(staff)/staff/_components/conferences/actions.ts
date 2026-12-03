"use server";

// The Server Actions of the conferences' staff pages. Each is a public
// endpoint, so each calls requireStaff() before anything else
// (tests/checks/staff-auth.test.ts). Each answers a result
// (lib/form-result.ts) or redirects. What a form fills in itself, such as
// an ID, is thrown on when it isn't that; what staff typed that can't be
// taken, and a conference that's gone, is a reason.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/accounts/auth.server";
import { conferenceFrom, conferenceSlugFrom } from "@/lib/conferences/forms";
import { createConference, editConference } from "@/lib/conferences/records.server";
import { changeWatching } from "@/lib/email/watchers.server";
import { refused, type FormResult } from "@/lib/form-result";
import { ownId, ownText, ownWatch } from "@/lib/staff-forms";

const LIST = "/staff/conferences";

/**
 * New conference: makes it, by its form, and opens its page. Refused
 * without a name, with a slug that can't be one, and with one another
 * conference has.
 */
export async function newConference(form: FormData): Promise<FormResult<"no-name" | "bad-slug" | "slug-taken">> {
  const { email } = await requireStaff();
  const read = conferenceFrom(form);
  if (!read.ok) return read;
  const slug = conferenceSlugFrom(form);
  if (!slug.ok) return slug;
  const made = await createConference(slug.slug, read.fields, email);
  if (!made.saved) return refused(made.reason);
  revalidatePath(LIST);
  redirect(`${LIST}/${slug.slug}`);
}

/** Saves a conference, the form's `slug`, and goes back to its page. Refused without a name, and for one that's gone. */
export async function saveConference(form: FormData): Promise<FormResult<"no-name" | "gone">> {
  const { email } = await requireStaff();
  const slug = ownText(form, "slug");
  const read = conferenceFrom(form);
  if (!read.ok) return read;
  const result = await editConference(slug, read.fields, email);
  revalidatePath(LIST, "layout");
  if (!result.saved) return refused(result.reason);
  redirect(`${LIST}/${slug}`);
}

/**
 * Watch or Stop watching, on a conference's page: starts or stops the
 * staff member watching the form's conference, by its ID. Refused for one
 * that's gone.
 */
export async function watchConferenceNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff();
  const there = await changeWatching({ conference: ownId(form) }, email, ownWatch(form));
  revalidatePath(LIST, "layout");
  return there ? { ok: true } : refused("gone");
}
