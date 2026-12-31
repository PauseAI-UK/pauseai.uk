"use server";

// Oversight's Server Actions: unblocking an address, marking an error done, and dismissing news. Each is a public endpoint, so each
// calls requireStaff() before anything else (tests/checks/staff-auth.test.ts).
import { refreshStaff } from "../ui/refresh-staff";
import { redirect } from "next/navigation";
import { refused, type FormResult } from "@/lib/form-result";
import { dismiss } from "@/lib/notifications/records.server";
import { ownId, typedText, unblockFrom } from "@/lib/staff-forms";
import { unblock } from "@/lib/oversight/delivery-problems.server";
import { isPoliticianAddress } from "@/lib/email/email.server";
import { setErrorDone } from "@/lib/oversight/errors-list.server";
import { ERRORS_LIST } from "@/lib/oversight/list-search";
import { requireStaff } from "@/lib/accounts/auth.server";
import { canOpen, type StaffPartId } from "@/lib/staff-sections";

/** The part whose people may unblock `address`: Addresses to fix for a politician's, Blocked addresses for any other. */
async function unblockingPart(address: string): Promise<StaffPartId> {
  return (await isPoliticianAddress(address)) ? "politicians/addresses-to-fix" : "supporters/blocked-addresses";
}

/**
 * Unblocks an address, on either page of blocked addresses or a politician's,
 * for those who can open its part (unblockingPart). Refused without the note
 * of why. An address someone else unblocked meanwhile is as unblocked as
 * was asked, and the pages are shown as they are. If the provider can't be
 * reached, the address stays blocked and the error is thrown on, for the
 * staff member to see and the errors page to keep.
 */
export async function unblockAddress(form: FormData): Promise<FormResult<"blank">> {
  const staff = await requireStaff(await unblockingPart(typedText(form, "address").toLowerCase()));
  const parsed = unblockFrom(form);
  if (!parsed.ok) return parsed;
  await unblock(parsed.address, staff.email, parsed.note);
  // The addresses page, the politicians list and their pages all show it.
  refreshStaff();
  return { ok: true };
}

/**
 * The button on an error's page: marks it done, as the admin, with `done`
 * "yes", and goes back to the list for the next; or to do again without,
 * staying on its page. Which error is the form's own, so thrown when it
 * isn't one.
 */
export async function setErrorDoneNow(form: FormData): Promise<FormResult<never>> {
  const { email } = await requireStaff("admin/errors");
  const id = ownId(form);
  const done = form.get("done") === "yes";
  await setErrorDone(id, done ? email : null);
  // Its page, and both tabs of the list.
  refreshStaff();
  if (done) redirect(ERRORS_LIST.path);
  return { ok: true };
}

/**
 * Dismiss, on news's strip on any page: ends it for everyone, as the staff
 * member, and shows the pages afresh, the sidebar's counts with them.
 * Refused for one that's ended since the page loaded.
 */
export async function dismissNotificationNow(form: FormData): Promise<FormResult<"gone">> {
  const { email, permissions } = await requireStaff("dashboard");
  const dismissed = await dismiss(ownId(form), email, (part) => canOpen(permissions, part));
  refreshStaff();
  return dismissed ? { ok: true } : refused("gone");
}
