"use server";

// Staff accounts' Server Actions: the accounts page's, and your own page's.
// Each is a public endpoint, so each calls requireStaff() before anything
// else (tests/checks/staff-auth.test.ts).
import { refreshStaff } from "../ui/refresh-staff";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/accounts/auth.server";
import { disconnectGmail } from "@/lib/email/gmail-access.server";
import {
  type AccountChange,
  addStaffAccount,
  endStaffSessions,
  removeStaffAccount,
  setPermissions,
} from "@/lib/accounts/staff-accounts.server";
import { ownEmail } from "@/lib/staff-forms";
import { addedFrom, partsFrom, emailedFrom, permissionsFrom } from "@/lib/accounts/forms";
import { setDealsWith } from "@/lib/accounts/deals-with.server";
import { type FormResult, refused } from "@/lib/form-result";
import { accountHref } from "@/lib/accounts/list-search";

/**
 * Where an admin goes after changing an account: back to its page, saying
 * why if the change was refused (the last admin, or the last on All for a
 * part); or, for an address not at pauseai.uk, which has none, or one
 * removed, to the accounts page, saying so.
 */
function afterChange(email: string, change: AccountChange | "removed" | "gone"): never {
  refreshStaff();
  if (change === "not-pauseai" || change === "removed" || change === "gone")
    redirect(`/staff/admin/accounts?notice=${change === "gone" ? "removed" : change}`);
  const page = accountHref(email);
  redirect(change === "last-admin" || change === "last" ? `${page}?notice=${change}` : page);
}

/**
 * Add staff: gives the address typed an account, as the admin, with what a
 * new account can open, then goes to its page to tick more. An address not
 * at pauseai.uk is refused, and said on the accounts page.
 */
export async function addStaffAccountNow(form: FormData): Promise<never> {
  const { email } = await requireStaff("admin/accounts");
  const address = addedFrom(form);
  afterChange(address, await addStaffAccount(address, email));
}

/**
 * A staff member's Permissions card: sets what they can open to exactly
 * the ticks in the form, as the admin, then goes back to their page. A
 * change refused (the last admin, the last on All for a part) is said on
 * the page, and changes nothing.
 */
export async function setPermissionsNow(form: FormData): Promise<never> {
  const { email } = await requireStaff("admin/accounts");
  const address = ownEmail(form);
  afterChange(address, await setPermissions(address, permissionsFrom(form), email));
}

/** A staff member's page: removes their account, ending their sessions, and says on the accounts page what that leaves them. One gone already is as removed as was asked. */
export async function removeStaffAccountNow(form: FormData): Promise<never> {
  const { email } = await requireStaff("admin/accounts");
  const address = ownEmail(form);
  const change = await removeStaffAccount(address, email);
  afterChange(address, change === "changed" || change === "unchanged" ? "removed" : change);
}

/** A staff member's page: ends every session they have, as the admin; the admin's own included, which logs them out. */
export async function endStaffSessionsNow(form: FormData): Promise<never> {
  const { email } = await requireStaff("admin/accounts");
  const address = ownEmail(form);
  await endStaffSessions(address, email);
  afterChange(address, "changed");
}

/**
 * Saves the Notifications card of `address`, as `by`: which sections and
 * parts they're on All for, and, of the parts they can open, which are
 * emailed to them. Refused, changing neither, for an account removed since
 * the page loaded, and for a change that would leave a part with nobody on
 * All.
 */
async function saveNotifications(address: string, form: FormData, by: string): Promise<FormResult<"gone" | "last">> {
  const change = await setDealsWith(address, partsFrom(form), by, emailedFrom(form));
  if (change === "gone" || change === "last") return refused(change);
  refreshStaff();
  return { ok: true };
}

/** A staff member's page: saves their Notifications card, as the admin. */
export async function setNotificationsNow(form: FormData): Promise<FormResult<"gone" | "last">> {
  const { email } = await requireStaff("admin/accounts");
  return saveNotifications(ownEmail(form), form, email);
}

/** Your own page: saves your Notifications card. */
export async function setMyNotifications(form: FormData): Promise<FormResult<"gone" | "last">> {
  const { email } = await requireStaff("me");
  return saveNotifications(email, form, email);
}

/** Disconnects your own Gmail, from your page, going back to it saying so, in place of how connecting went. */
export async function disconnectMyGmail(): Promise<never> {
  const { email } = await requireStaff("me");
  await disconnectGmail(email, email);
  refreshStaff();
  redirect("/staff/me?gmail=disconnected");
}
