"use server";

// The asks pages' Server Actions: an ask's form, saving it or deleting it.
// Each is a public endpoint, so each calls requireStaff() before anything
// else (tests/checks/staff-auth.test.ts).
import { staffHref } from "@/lib/staff-links";
import { refreshStaff } from "../ui/refresh-staff";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/accounts/auth.server";
import { addAsk, type AskChange, type AskRefusal, deleteAsk, editAsk } from "@/lib/asks/records.server";
import { refused, type FormResult, type Refused } from "@/lib/form-result";
import { ownText } from "@/lib/staff-forms";
import { askFrom, type AskNotice } from "@/lib/asks/forms";
import { staffBack } from "@/lib/staff-back";

/**
 * Where an ask's form goes after a save or a delete: to `back`, saying it's
 * `saved`; or nowhere, refused, for the form to say why.
 */
function afterAsk(back: string, result: AskChange, saved: AskNotice): Refused<AskRefusal> {
  refreshStaff();
  if (!result.saved) return refused(result.reason);
  const [path, query = ""] = back.split("?");
  const params = new URLSearchParams(query);
  params.set("notice", saved);
  redirect(`${path}?${params}`);
}

/**
 * An ask's form: adds the ask, or with its slug, saves it; then goes back to
 * where it was opened from. Refused for its kind while it has answers, or
 * for one deleted meanwhile.
 */
export async function saveAskNow(form: FormData): Promise<FormResult<AskRefusal>> {
  const { email } = await requireStaff("politicians/asks");
  const slug = String(form.get("slug") ?? "");
  const back = staffBack(String(form.get("back") ?? ""), staffHref.asks);
  const ask = askFrom(form);
  return afterAsk(back, slug ? await editAsk(slug, ask, email) : await addAsk(ask, email), slug ? "saved" : "added");
}

/**
 * An ask's Delete: deletes it, then goes to the asks page. Refused for one
 * the code names or something refers to, or one deleted meanwhile.
 */
export async function deleteAskNow(form: FormData): Promise<FormResult<AskRefusal>> {
  const { email } = await requireStaff("politicians/asks");
  const slug = ownText(form, "slug");
  return afterAsk(staffHref.asks, await deleteAsk(slug, email), "deleted");
}
