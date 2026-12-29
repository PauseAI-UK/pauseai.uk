"use server";

// The Keys page's Server Actions. Each is a public endpoint, so it calls
// requireStaff() before anything else (tests/checks/staff-auth.test.ts).
import { requireStaff } from "@/lib/accounts/auth.server";
import type { FormResult } from "@/lib/form-result";
import { setUpKey } from "@/lib/keys/checks.server";
import { servicesOf, thatCome, type KeyService } from "@/lib/keys/keys";
import { keepKey } from "@/lib/server/organisation-keys.server";
import { ownText, typedText } from "@/lib/staff-forms";
import { refreshStaff } from "../ui/refresh-staff";

/**
 * A service's card: keeps the key pasted as the organisation's key to it,
 * replacing any, as the admin. A service the organisation's page doesn't
 * ask for, or a key that comes another way than by an admin pasting it, is
 * the form's doing, so it throws; a key left blank is refused.
 */
export async function pasteKeyNow(form: FormData): Promise<FormResult<"blank">> {
  const staff = await requireStaff("admin/keys");
  const service = ownText(form, "service");
  const asked: string[] = thatCome(servicesOf(staff.organisation), "pasted");
  if (!asked.includes(service)) throw new Error(`The Keys page asks for no key to ${service}`);
  const key = typedText(form, "key");
  if (!key) return { ok: false, reason: "blank" };
  await keepKey(service as KeyService, key, staff.email);
  refreshStaff();
  return { ok: true };
}

/**
 * A key's row: sets up a key its service gives, as the admin, so the
 * service has the webhook the key is for and the site keeps the key
 * (setUpKey()). A service the organisation's page doesn't ask for, or a key
 * that comes another way, is the form's doing, so it throws.
 */
export async function setUpKeyNow(form: FormData): Promise<FormResult<never>> {
  const staff = await requireStaff("admin/keys");
  const service = ownText(form, "service");
  const given: string[] = thatCome(servicesOf(staff.organisation), "given");
  if (!given.includes(service)) throw new Error(`The Keys page sets up no key to ${service}`);
  await setUpKey(service as KeyService, staff.organisation, staff.email);
  refreshStaff();
  return { ok: true };
}
