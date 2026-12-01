"use server";

// The Server Actions that choose who a mailing to politicians is for, from
// the politicians list: starting a draft, ticking and unticking, pasting
// names, and deleting the draft. Each is a public endpoint, so each calls
// requireStaff() before anything else (tests/checks/staff-auth.test.ts).
// Apart from the rest of the mailing pages' actions (./actions.ts), which
// send and answer, so that the list doesn't reach what sends.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ownId, ownNumber } from "@/lib/staff-forms";
import { refused, type FormResult } from "@/lib/form-result";
import { filtersPath, type Params } from "@/lib/list-params";
import {
  changePicks,
  createDraft,
  deleteDraft,
  foundIds,
  keepPasted,
  picksOf,
  type PickChange,
} from "@/lib/mailings/drafts.server";
import { mailingAudience } from "@/lib/mailings/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { staffBack } from "@/lib/staff-back";
import { storedFilter } from "@/lib/stored-filters";
import { POLITICIANS_LIST } from "@/lib/politicians/list-search";
import { pageOf, toPoliticians } from "./action-checks.server";

/** Politicians' IDs, as a component passes them: thrown when they aren't that (ownNumber). */
function ownPoliticians(value: unknown): number[] {
  if (!Array.isArray(value)) throw new Error("A mailing's action came without its politicians");
  return value.map((one) => ownNumber(one, "its politician"));
}

/**
 * Deletes the form's draft, then goes to the list of mailings. One that's
 * gone already is as deleted as was asked; one someone has scheduled since
 * is refused, and its page shown afresh.
 */
export async function deleteMailingDraft(form: FormData): Promise<FormResult<"not-draft">> {
  const { email } = await requireStaff();
  const id = ownId(form);
  await toPoliticians(id);
  const deleted = await deleteDraft(id, email);
  revalidatePath("/staff/mailings");
  if (!deleted && (await mailingAudience(id))) {
    revalidatePath(pageOf(id));
    revalidatePath("/staff/politicians");
    return refused("not-draft");
  }
  redirect("/staff/mailings");
}

/** The form's fields but `skip`, as the politicians list's parameters. */
function formParams(form: FormData, skip: string[]): Params {
  const params: Record<string, string[]> = {};
  for (const [name, value] of form.entries()) {
    if (typeof value === "string" && !skip.includes(name)) (params[name] ??= []).push(value);
  }
  return params;
}

/**
 * Makes a new mailing, a draft. From the list with a filter, with its
 * fields and `found`, it starts with everyone the filter finds ticked, on
 * that filter, and opens the politicians list choosing who it's for; from
 * the list with none, or the list of mailings, with no one, and opens the
 * draft, to choose its ask first.
 */
export async function newMailing(form: FormData): Promise<never> {
  const { email } = await requireStaff();
  const found = form.has("found");
  const params = storedFilter(POLITICIANS_LIST, formParams(form, ["found"])).params;
  const picks = found ? picksOf(await foundIds(params), params) : picksOf([]);
  const { id } = await createDraft(email, picks, {});
  revalidatePath("/staff/mailings");
  redirect(found ? filtersPath("/staff/politicians", params, { mailing: String(id) }) : pageOf(id));
}

/**
 * Changes who's ticked for draft `mailing`, and shows `path` afresh.
 * Refused for one that's gone, or no longer a draft.
 */
async function pick(mailing: number, change: PickChange, path: string): Promise<FormResult<"gone">> {
  const changed = await changePicks(mailing, change);
  revalidatePath(path);
  return changed ? { ok: true } : refused("gone");
}

/** Ticks a politician for a draft, or unticks them. */
export async function pickPolitician(
  mailing: number,
  politician: number,
  ticked: boolean,
): Promise<FormResult<"gone">> {
  await requireStaff();
  await toPoliticians(ownNumber(mailing, "its ID"));
  const one = [ownNumber(politician, "its politician")];
  return pick(mailing, ticked ? { tick: one } : { untick: one }, "/staff/politicians");
}

/** Ticks everyone the politicians list's `params` find for a draft, on every page, or unticks them. */
export async function pickFound(mailing: number, params: Params, ticked: boolean): Promise<FormResult<"gone">> {
  await requireStaff();
  await toPoliticians(ownNumber(mailing, "its ID"));
  if (typeof params !== "object" || params === null) throw new Error("A mailing's action came without its filters");
  return pick(mailing, ticked ? { found: params } : { untick: await foundIds(params) }, "/staff/politicians");
}

/** Unticks everyone for a draft, to start again: bound to its ID, for a form or a tick box. */
export async function untickAll(mailing: number): Promise<FormResult<"gone">> {
  await requireStaff();
  await toPoliticians(ownNumber(mailing, "its ID"));
  return pick(mailing, { clear: true }, "/staff/politicians");
}

/**
 * Looks for who each line of the form's names is, for the draft the list on
 * `back` is choosing for, and keeps that with the draft; then goes to the
 * list's paste tab, to show who each found, unticked till they're ticked
 * there. The form's on a list that's choosing for a draft, so thrown without
 * the names or the draft. Refused for a draft that's gone, or no longer one,
 * and the list shown afresh.
 */
export async function pasteNames(form: FormData): Promise<FormResult<"gone">> {
  await requireStaff();
  const text = form.get("names");
  const back = staffBack(String(form.get("back") ?? ""), "/staff/politicians");
  if (typeof text !== "string") throw new Error("Paste names came without the names");
  const url = new URL(back, "http://staff");
  const mailing = Number(url.searchParams.get("mailing"));
  if (!Number.isSafeInteger(mailing) || mailing < 1) throw new Error("Paste names came without the draft it's for");
  const lines = text
    .split(/\r?\n/)
    .map((one) => one.trim())
    .filter(Boolean);
  if (!(await keepPasted(mailing, lines))) {
    revalidatePath("/staff/politicians");
    return refused("gone");
  }
  url.searchParams.set("tab", "pasted");
  redirect(`${url.pathname}${url.search}`);
}

/** Leave them out, under a draft's warning: unticks these politicians for it, such as those who already answered its ask. */
export async function leaveOutOfMailing(mailing: number, politicians: number[]): Promise<FormResult<"gone">> {
  await requireStaff();
  await toPoliticians(ownNumber(mailing, "its ID"));
  return pick(mailing, { untick: ownPoliticians(politicians) }, pageOf(mailing));
}

/** Ticks these politicians for a draft, or unticks them: everyone a paste found, from the box over them. */
export async function pickMany(mailing: number, politicians: number[], ticked: boolean): Promise<FormResult<"gone">> {
  await requireStaff();
  await toPoliticians(ownNumber(mailing, "its ID"));
  const them = ownPoliticians(politicians);
  return pick(mailing, ticked ? { tick: them } : { untick: them }, "/staff/politicians");
}
