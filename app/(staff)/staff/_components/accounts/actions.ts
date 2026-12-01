"use server";

// Staff accounts' Server Actions: the accounts page's, and your own page's.
// Each is a public endpoint, so each calls requireStaff() before anything
// else (tests/checks/staff-auth.test.ts).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/accounts/auth.server";
import { disconnectGmail } from "@/lib/email/gmail-access.server";
import {
  type AccountChange,
  endStaffSessions,
  removeStaffAccount,
  saveStaffAccount,
} from "@/lib/accounts/staff-accounts.server";
import { ownEmail } from "@/lib/staff-forms";
import { categoriesFrom, emailedFrom, permissionsFrom } from "@/lib/accounts/forms";
import { setDealsWith, setNotEmailed } from "@/lib/accounts/deals-with.server";
import { categoriesFor } from "@/lib/accounts/deals-with";
import { type FormResult, refused } from "@/lib/form-result";
import { accountHref } from "@/lib/accounts/list-search";

/**
 * Where an admin goes after changing an account: back to its page, saying
 * why if the change was refused (the last admin, or the last to deal with
 * a category); or, for an address not at pauseai.uk,
 * which has none, or one just removed, to the accounts page, saying so.
 */
function afterChange(email: string, change: AccountChange | "removed"): never {
  revalidatePath("/staff/accounts", "layout");
  if (change === "not-pauseai" || change === "removed") redirect(`/staff/accounts?notice=${change}`);
  const page = accountHref(email);
  redirect(change === "last-admin" || change === "last" ? `${page}?notice=${change}` : page);
}

/**
 * Add staff, and a staff member's Permissions: gives an address an account
 * with exactly the permissions in the form, adding it if it has none, as
 * the admin, then goes to its page. A change refused (the last admin, an
 * address not at pauseai.uk, which what's typed for someone new may not
 * be) is said on the page, and changes nothing.
 */
export async function saveStaffAccountNow(form: FormData): Promise<never> {
  const { email } = await requireStaff("admin");
  const account = permissionsFrom(form);
  afterChange(account.email, await saveStaffAccount(account.email, account.permissions, email));
}

/** A staff member's page: removes their account, ending their sessions, and says on the accounts page what that leaves them. One gone already is as removed as was asked. */
export async function removeStaffAccountNow(form: FormData): Promise<never> {
  const { email } = await requireStaff("admin");
  const address = ownEmail(form);
  const change = await removeStaffAccount(address, email);
  afterChange(address, change === "changed" || change === "unchanged" ? "removed" : change);
}

/** A staff member's page: ends every session they have, as the admin; the admin's own included, which logs them out. */
export async function endStaffSessionsNow(form: FormData): Promise<never> {
  const { email } = await requireStaff("admin");
  const address = ownEmail(form);
  await endStaffSessions(address, email);
  afterChange(address, "changed");
}

/**
 * A staff member's page: sets what they're notified about all of, as the
 * admin. Refused for an account removed since the page loaded, and for a
 * change that would leave a category with nobody on All.
 */
export async function setDealsWithNow(form: FormData): Promise<FormResult<"gone" | "last">> {
  const { email } = await requireStaff("admin");
  const address = ownEmail(form);
  const change = await setDealsWith(address, categoriesFrom(form), email);
  if (change === "gone" || change === "last") return refused(change);
  revalidatePath("/staff", "layout");
  return { ok: true };
}

/**
 * Your own page: sets which categories you're notified about all of, and,
 * of those your permissions allow, which you're not emailed about. Refused,
 * changing neither, if it would leave a category with nobody on All.
 */
export async function setMyNotifications(form: FormData): Promise<FormResult<"last">> {
  const { email, permissions } = await requireStaff();
  const emailed = emailedFrom(form);
  if ((await setDealsWith(email, categoriesFrom(form), email)) === "last") return refused("last");
  await setNotEmailed(
    email,
    categoriesFor(permissions).filter((category) => !emailed.includes(category)),
  );
  revalidatePath("/staff", "layout");
  return { ok: true };
}

/** Disconnects your own Gmail, from your page, going back to it saying so, in place of how connecting went. */
export async function disconnectMyGmail(): Promise<never> {
  const { email } = await requireStaff();
  await disconnectGmail(email, email);
  revalidatePath("/staff/me");
  redirect("/staff/me?gmail=disconnected");
}
