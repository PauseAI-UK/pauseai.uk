"use server";

// Staff accounts' Server Actions: the accounts page's, and your own page's.
// Each is a public endpoint, so each calls requireStaff() before anything
// else (tests/checks/staff-auth.test.ts).
import { staffHref } from "@/lib/staff-links";
import { refreshStaff } from "../ui/refresh-staff";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/accounts/auth.server";
import { disconnectGmail } from "@/lib/email/gmail-access.server";
import {
  type AccountRefusal,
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

/** Where an admin goes once an account is removed: the accounts page, saying what that leaves them. */
function afterRemoval(): never {
  refreshStaff();
  redirect(`${staffHref.accounts}?notice=removed`);
}

/** Where an admin goes once an account is changed: its page. */
function toAccount(email: string): never {
  refreshStaff();
  redirect(accountHref(email));
}

/**
 * Add staff: gives the address typed an account, as the admin, with what a
 * new account can open, then goes to its page to tick more. Refused for an
 * address not at one of the organisation's staff domains.
 */
export async function addStaffAccountNow(form: FormData): Promise<FormResult<"not-pauseai">> {
  const { email } = await requireStaff("admin/accounts");
  const address = addedFrom(form);
  const change = await addStaffAccount(address, email);
  return change === "not-pauseai" ? refused(change) : toAccount(address);
}

/**
 * A staff member's Permissions card: sets what they can open to exactly
 * the ticks in the form, as the admin, then goes back to their page.
 * Refused, changing nothing, for the last admin and the last on All for a
 * part; and for an account removed since the page loaded, it goes to the
 * accounts page, which says what that leaves them.
 */
export async function setPermissionsNow(form: FormData): Promise<FormResult<AccountRefusal>> {
  const { email } = await requireStaff("admin/accounts");
  const address = ownEmail(form);
  const change = await setPermissions(address, permissionsFrom(form), email);
  if (change === "last-admin" || change === "last") return refused(change);
  return change === "gone" ? afterRemoval() : toAccount(address);
}

/**
 * A staff member's page: removes their account, ending their sessions, and
 * says on the accounts page what that leaves them. One gone already is as
 * removed as was asked. Refused for the last admin, and the last on All for
 * a part.
 */
export async function removeStaffAccountNow(form: FormData): Promise<FormResult<AccountRefusal>> {
  const { email } = await requireStaff("admin/accounts");
  const change = await removeStaffAccount(ownEmail(form), email);
  return change === "last-admin" || change === "last" ? refused(change) : afterRemoval();
}

/** A staff member's page: ends every session they have, as the admin; the admin's own included, which logs them out. */
export async function endStaffSessionsNow(form: FormData): Promise<never> {
  const { email } = await requireStaff("admin/accounts");
  const address = ownEmail(form);
  await endStaffSessions(address, email);
  toAccount(address);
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
  redirect(`${staffHref.me}?gmail=disconnected`);
}
