"use server";

// The Server Actions of the campaigns' staff pages: a campaign staff make,
// and any campaign's letter. Each is a public endpoint, so each calls
// requireStaff() before anything else (tests/checks/staff-auth.test.ts).
// Each answers a result (lib/form-result.ts) or redirects. What a form or a
// component fills in itself, such as an ID, is thrown on when it isn't that;
// what staff typed that can't be taken, and a campaign or draft that's
// gone, is a reason.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/accounts/auth.server";
import { changeWatching } from "@/lib/email/watchers.server";
import {
  campaignLetterChangesFrom,
  discardCampaignDraft,
  publishCampaignDraft,
  saveCampaignDraft,
} from "@/lib/campaigns/campaign-letters.server";
import {
  createCampaign,
  deleteCampaign,
  editCampaign,
  siteCampaign,
  type CampaignFields,
} from "@/lib/campaigns/made-campaigns.server";
import { countLetterReplies, markCampaignReplyDone } from "@/lib/campaigns/replies.server";
import { refused, type FormResult } from "@/lib/form-result";
import { ownId, ownNumber, ownText, ownWatch } from "@/lib/staff-forms";
import { setAskStatus } from "../politicians/actions";

/** A campaign whose letter staff write, by its slug, as its letter's page passes it: thrown when it isn't one (ownNumber). */
async function ownCampaign(slug: unknown): Promise<string> {
  if (typeof slug !== "string" || !(await siteCampaign(slug)))
    throw new Error("A campaign letter's action came without its campaign");
  return slug;
}

/** A field of a campaign's form as it was typed or chosen, trimmed; blank for one it didn't send. */
function typed(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * A campaign's title and ask from its form: refused without a title. An ask
 * no row has, which isn't one of the form's options, is thrown on by the
 * campaigns table's foreign key.
 */
function campaignFields(form: FormData): CampaignFields | undefined {
  const title = typed(form, "title");
  return title ? { title, ask: typed(form, "ask") || null } : undefined;
}

/** New campaign: makes it, by its title and ask, and opens its page, to write its letter. Refused without a title. */
export async function newCampaign(form: FormData): Promise<FormResult<"no-title">> {
  const { email } = await requireStaff("supporters");
  const fields = campaignFields(form);
  if (!fields) return refused("no-title");
  const slug = await createCampaign(fields, email);
  revalidatePath("/staff/campaigns");
  redirect(`/staff/campaigns/${slug}`);
}

/**
 * Saves a campaign staff made, the form's `slug`, and goes back to its page.
 * Refused without a title, for a change of ask once letters have been
 * written for it, and for one deleted since.
 */
export async function saveCampaign(form: FormData): Promise<FormResult<"no-title" | "ask-fixed" | "gone">> {
  const { email } = await requireStaff("supporters");
  const slug = ownText(form, "slug");
  const fields = campaignFields(form);
  if (!fields) return refused("no-title");
  const result = await editCampaign(slug, fields, email);
  if (!result.saved) return refused(result.reason);
  revalidatePath("/staff/campaigns", "layout");
  redirect(`/staff/campaigns/${slug}`);
}

/** Deletes a campaign staff made, the form's `slug`, and goes to the campaigns page. Refused once letters have been written for it. */
export async function deleteCampaignNow(form: FormData): Promise<FormResult<"in-use" | "gone">> {
  const { email } = await requireStaff("supporters");
  const result = await deleteCampaign(ownText(form, "slug"), email);
  if (!result.saved) return refused(result.reason);
  revalidatePath("/staff/campaigns", "layout");
  redirect("/staff/campaigns");
}

/** Saves the changes to a campaign's draft letter, if no one else has saved it since `version`. */
export async function saveCampaignLetter(
  id: number,
  version: number,
  changes: unknown,
): Promise<FormResult<"conflict" | "not-draft" | "gone", { version: number }>> {
  const { email } = await requireStaff("supporters");
  const parsed = campaignLetterChangesFrom(changes);
  if (!parsed) throw new Error("A campaign letter's save came with changes that aren't a letter's");
  const result = await saveCampaignDraft(ownNumber(id, "its ID"), ownNumber(version, "its version"), parsed, email);
  return result.saved ? { ok: true, version: result.version } : refused(result.reason);
}

/**
 * Publishes campaign `slug`'s draft at `version`, so supporters start from
 * it, then goes to the campaign's page. Refused if it's been saved since,
 * published or discarded, or has no subject or letter.
 */
export async function publishCampaignLetter(
  slug: string,
  id: number,
  version: number,
): Promise<FormResult<"conflict" | "not-draft" | "gone" | "no-subject" | "no-letter">> {
  const { email } = await requireStaff("supporters");
  const campaign = await ownCampaign(slug);
  const result = await publishCampaignDraft(ownNumber(id, "its ID"), ownNumber(version, "its version"), email);
  if (!result.saved) return refused(result.reason);
  revalidatePath(`/staff/campaigns/${campaign}`);
  redirect(`/staff/campaigns/${campaign}`);
}

/** Throws away campaign `slug`'s draft letter, the form's `id`, then goes to the campaign's page. */
export async function discardCampaignLetter(slug: string, form: FormData): Promise<FormResult<never>> {
  await requireStaff("supporters");
  const campaign = await ownCampaign(slug);
  await discardCampaignDraft(ownId(form));
  revalidatePath(`/staff/campaigns/${campaign}`);
  redirect(`/staff/campaigns/${campaign}`);
}

/**
 * Watch or Stop watching, on a campaign's page: starts or stops the staff
 * member watching the form's campaign. Refused for one that's gone.
 */
export async function watchCampaignNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("supporters");
  const slug = ownText(form, "slug");
  const there = await changeWatching({ campaign: slug }, email, ownWatch(form));
  revalidatePath(`/staff/campaigns/${slug}`);
  return there ? { ok: true } : refused("gone");
}

/**
 * Nothing to do, under a politician's reply on a campaign's letter's page:
 * marks it, and those before it, as needing nothing, as the staff member;
 * then the campaigns' and letters' pages are shown afresh. Refused for a
 * reply someone has dealt with since the page loaded, or that's gone.
 */
export async function nothingToDoOnCampaign(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("supporters");
  const marked = await markCampaignReplyDone(ownId(form, "replyId"), email);
  revalidatePath("/staff/campaigns", "layout");
  revalidatePath("/staff/letters", "layout");
  return marked ? { ok: true } : refused("gone");
}

/**
 * The answer box, on a politician's page and a mailing's letter's: sets
 * their answer to an ask as setAskStatus does, then counts the replies
 * waiting again, a campaign's and a mailing's, as an answer deals with every
 * reply of theirs to a letter with that ask. Here, as campaigns is the
 * feature that uses both the others.
 */
export async function setAnswerAndCount(form: FormData): Promise<FormResult<"blank">> {
  await requireStaff();
  const result = await setAskStatus(form);
  if (!result.ok) return result;
  await countLetterReplies();
  revalidatePath("/staff/campaigns", "layout");
  revalidatePath("/staff/letters", "layout");
  return result;
}

/**
 * Set answer, under a politician's reply on a campaign's letter's page, or
 * the ask's form beside it: sets their answer to the campaign's ask as
 * setAnswerAndCount does, for those with the supporters permission.
 */
export async function setAskStatusOnCampaign(form: FormData): Promise<FormResult<"blank">> {
  await requireStaff("supporters");
  return setAnswerAndCount(form);
}
