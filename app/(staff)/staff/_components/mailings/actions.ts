"use server";

// The Server Actions of the mailing pages. Each is a public endpoint, so
// each calls requireStaff() before anything else (tests/checks/staff-auth.test.ts).
// Each answers a result (lib/form-result.ts) or redirects. What a form or a
// component fills in itself, such as an ID, is thrown on when it isn't that,
// after requireStaff(); a mailing that's gone, or has moved on so the change
// can't be made, is a reason.
import { refreshStaff } from "../ui/refresh-staff";
import { redirect } from "next/navigation";
import { dueAtFrom, ownId, ownNumber, ownWatch } from "@/lib/staff-forms";
import { refused, type FormResult } from "@/lib/form-result";
import {
  addAttachment,
  copyMailing,
  getWrittenMailing,
  mailingChangesFrom,
  removeAttachment,
  rescheduleMailing,
  saveDraft,
  stopMailing,
  type MailingAttachmentSummary,
} from "@/lib/mailings/drafts.server";
import { scheduleMailing, sendTestCopy } from "@/lib/mailings/draft-sends.server";
import { wentOnce } from "@/lib/letters/channels.server";
import { politicianAudience } from "@/lib/mailings/recipients.server";
import { answerLetterReply, markNothingToDo } from "@/lib/mailings/replies.server";
import { looksLikeEmail } from "@/lib/email-address";
import { requireStaff } from "@/lib/accounts/auth.server";
import { changeWatching } from "@/lib/notifications/watchers.server";
import { now } from "@/lib/now";
import { sendsAt } from "@/lib/staff-time";
import { pageOf, toPoliticians } from "./action-checks.server";

/** What draft `id` has attached, with the version that adding or taking off a file just made of it. */
async function attachedAt(id: number, version: number) {
  return { ok: true as const, version, attachments: (await getWrittenMailing(id))!.attachments };
}

/**
 * Saves a draft's changes, if no one else has saved it since `version`.
 * Refused, the writer keeps what was typed and says so, so the page isn't
 * shown afresh.
 */
export async function saveMailing(
  id: number,
  version: number,
  changes: unknown,
): Promise<FormResult<"conflict" | "not-draft" | "gone", { version: number }>> {
  await requireStaff("politicians/mailings");
  await toPoliticians(ownNumber(id, "its ID"));
  const parsed = mailingChangesFrom(changes);
  if (!parsed) throw new Error("A draft's save came with changes that aren't a mailing's");
  const result = await saveDraft(id, ownNumber(version, "its version"), parsed);
  return result.saved ? { ok: true, version: result.version } : refused(result.reason);
}

/** Attaches the form's file to a draft at its version. */
export async function attachToMailing(
  form: FormData,
): Promise<
  FormResult<
    "conflict" | "not-draft" | "gone" | "too-big",
    { version: number; attachments: MailingAttachmentSummary[] }
  >
> {
  await requireStaff("politicians/mailings");
  const id = ownId(form);
  const version = ownId(form, "version");
  const file = form.get("file");
  if (!(file instanceof File) || !file.name) throw new Error("A draft's new file came without the file");
  await toPoliticians(id);
  const result = await addAttachment(id, version, {
    filename: file.name,
    contentType: file.type || "application/octet-stream",
    content: Buffer.from(await file.arrayBuffer()),
  });
  return result.saved ? attachedAt(id, result.version) : refused(result.reason);
}

/** Takes a file off a draft at its version. */
export async function detachFromMailing(
  id: number,
  version: number,
  attachmentId: number,
): Promise<
  FormResult<"conflict" | "not-draft" | "gone", { version: number; attachments: MailingAttachmentSummary[] }>
> {
  await requireStaff("politicians/mailings");
  await toPoliticians(ownNumber(id, "its ID"));
  const result = await removeAttachment(id, ownNumber(version, "its version"), ownNumber(attachmentId, "its file"));
  return result.saved ? attachedAt(id, result.version) : refused(result.reason);
}

/**
 * Sends one recipient's email of a draft, as they'd get it, to `to`, or
 * with none the staff member, and says where it went. Refused for a draft
 * that's gone, for a politician who's no longer one of its recipients, and
 * when the email couldn't be sent; for the first two its page is shown
 * afresh. The page sends only an address that looks like one, so one that
 * doesn't is thrown on.
 */
export async function sendMailingTest(
  id: number,
  politicianId: number,
  to = "",
): Promise<FormResult<"gone" | "not-recipient" | "not-sent", { to: string }>> {
  const { email } = await requireStaff("politicians/mailings");
  ownNumber(id, "its ID");
  ownNumber(politicianId, "its politician");
  const address = to.trim() || email;
  if (!looksLikeEmail(address)) throw new Error("A test copy came with an address that doesn't look like one");
  const mailing = await getWrittenMailing(id);
  const recipient = mailing && (await politicianAudience(mailing.filter)).recipients.find((r) => r.id === politicianId);
  if (!mailing || !recipient) {
    refreshStaff();
    return refused(mailing ? "not-recipient" : "gone");
  }
  const result = await sendTestCopy(mailing, recipient, address);
  return wentOnce(result) ? { ok: true, to: address } : refused("not-sent");
}

/**
 * Schedules a draft at its version, if nothing stops it. Refused as a save
 * is, or for "problems": something the page checks too, changed since it
 * loaded, which the page, shown afresh, then says.
 */
export async function scheduleMailingNow(
  id: number,
  version: number,
): Promise<FormResult<"conflict" | "not-draft" | "gone" | "problems">> {
  const { email } = await requireStaff("politicians/mailings");
  await toPoliticians(ownNumber(id, "its ID"));
  const result = await scheduleMailing(id, ownNumber(version, "its version"), email);
  refreshStaff();
  if (result.scheduled) return { ok: true };
  return refused("reason" in result ? result.reason : "problems");
}

/**
 * Stops the form's mailing: a scheduled one becomes a draft again; one
 * sending sends no more. Refused for one that's neither any more, or gone.
 */
export async function stopMailingNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("politicians/mailings");
  const id = ownId(form);
  await toPoliticians(id);
  const stopped = await stopMailing(id, email);
  refreshStaff();
  return stopped ? { ok: true } : refused("gone");
}

/**
 * Changes when the form's scheduled mailing goes: its day and hour, in the
 * organisation's zone, which the form's own controls choose, so thrown when they're not
 * a time. Refused for a time that has passed, as one can while the form
 * stays open, and for a mailing no longer scheduled, or gone.
 */
export async function rescheduleMailingNow(form: FormData): Promise<FormResult<"too-soon" | "gone">> {
  const { email, organisation } = await requireStaff("politicians/mailings");
  const id = ownId(form);
  const dueAt = dueAtFrom(form, organisation);
  if (!dueAt) throw new Error("A mailing's new time came as none the form offers");
  await toPoliticians(id);
  if (sendsAt(dueAt) <= now()) return refused("too-soon");
  const changed = await rescheduleMailing(id, dueAt, email);
  refreshStaff();
  return changed ? { ok: true } : refused("gone");
}

/**
 * Copy mailing, on a mailing's page: makes a draft that copies the form's
 * mailing (copyMailing), and opens it. Refused for one that's gone, and its
 * page shown afresh.
 */
export async function copyMailingNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("politicians/mailings");
  const id = ownId(form);
  const copy = await copyMailing(id, email);
  refreshStaff();
  if (!copy) return refused("gone");
  redirect(pageOf(copy));
}

/**
 * Nothing to do, under a politician's reply to a mailing's letter: marks it,
 * and those before it, as needing nothing, as the staff member; then the
 * mailing's pages are shown afresh. Refused for a reply someone has dealt
 * with since the page loaded, or that's gone.
 */
export async function nothingToDoNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("politicians/mailings");
  const marked = await markNothingToDo(ownId(form, "replyId"), email);
  refreshStaff();
  return marked ? { ok: true } : refused("gone");
}

/** A draft's own ID, as the page makes it: a UUID. */
const DRAFT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Send reply, under a politician's reply to a mailing's letter: sends the
 * staff member's answer, once for the page's `draftId`, and shows the
 * mailing's pages afresh once it's gone; says whether it went, or why not.
 * One that didn't go leaves the page as it is, with what was typed.
 */
export async function answerLetterReplyNow(
  replyId: number,
  draftId: string,
  body: unknown,
): Promise<FormResult<"blank" | "gone" | "blocked" | "failed" | "window">> {
  const { email } = await requireStaff("politicians/mailings");
  ownNumber(replyId, "its reply");
  if (!DRAFT_ID.test(draftId)) throw new Error("An answer to a reply came without its draft's ID");
  const result = await answerLetterReply(replyId, draftId, body, email);
  if (!result.sent) return refused(result.reason);
  refreshStaff();
  return { ok: true };
}

/**
 * Watch or Stop watching, on a mailing's page: starts or stops the staff
 * member watching the form's mailing. Refused for one that's gone.
 */
export async function watchMailingNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("politicians/mailings");
  const id = ownId(form);
  const on = ownWatch(form);
  await toPoliticians(id);
  const there = await changeWatching({ mailing: id }, email, on);
  refreshStaff();
  return there ? { ok: true } : refused("gone");
}
