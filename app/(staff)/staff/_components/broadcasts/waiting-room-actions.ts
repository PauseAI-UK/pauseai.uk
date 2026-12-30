"use server";

// The WhatsApp waiting room's Server Actions: letting someone in, dismissing
// them, answering them, and setting the community's link. Each is a public endpoint, so each
// calls requireStaff() before anything else (tests/checks/staff-auth.test.ts).
import { refreshStaff } from "../ui/refresh-staff";
import { refused, type FormResult } from "@/lib/form-result";
import { requireStaff } from "@/lib/accounts/auth.server";
import { ownId } from "@/lib/staff-forms";
import {
  answerWaiting,
  dismiss,
  letInByStaff,
  messagedByStaff,
  nothingToDo,
  setCommunityLink,
  type DecisionRefusal,
} from "@/lib/broadcasts/waiting-room.server";
import type { AnswerRefusal } from "../mailings/AnswerableReply";

/** Let in, send the link: someone the form's own `id` names. Refused if they've gone, or no link is set. */
export async function letInNow(form: FormData): Promise<FormResult<DecisionRefusal>> {
  const { email } = await requireStaff("supporters/waiting-room");
  const result = await letInByStaff(ownId(form), email);
  refreshStaff();
  return result;
}

/** Records a chat with someone, the form's own `id`, opened in the staff member's own WhatsApp, which lets them in. Refused if they've gone. */
export async function messagedNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("supporters/waiting-room");
  const result = await messagedByStaff(ownId(form), email);
  refreshStaff();
  return result;
}

/** Dismisses someone for good: the form's own `id`. Refused if they've gone. */
export async function dismissNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("supporters/waiting-room");
  const result = await dismiss(ownId(form), email);
  refreshStaff();
  return result;
}

/**
 * Sends our answer, `body`, to someone held or let in, `id`, which the reply
 * box passes: thrown when it isn't an ID, as that's a bug in it or a request
 * made up. The box's draft ID goes unused, as its Send waits while it sends.
 * The page isn't refreshed, so their row stays where it is (WaitingAnswer).
 */
export async function answerWaitingNow(
  id: number,
  _draftId: string,
  body: unknown,
): Promise<FormResult<AnswerRefusal>> {
  const { email } = await requireStaff("supporters/waiting-room");
  if (!Number.isSafeInteger(id) || id < 1)
    throw new Error("An answer in the waiting room came without its person's ID");
  const result = await answerWaiting(id, body, email);
  return result.sent ? { ok: true } : refused(result.reason);
}

/** Marks someone let in as needing nothing more: the form's own `id`. Refused if they've gone. */
export async function nothingToDoNow(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("supporters/waiting-room");
  const result = await nothingToDo(ownId(form), email);
  refreshStaff();
  return result;
}

/** Sets the community's link to what staff pasted in `link`. Refused if it isn't an invite link. */
export async function setLinkNow(form: FormData): Promise<FormResult<"not-a-link">> {
  const { email } = await requireStaff("supporters/waiting-room");
  const result = await setCommunityLink(String(form.get("link") ?? ""), email);
  refreshStaff();
  return result;
}
