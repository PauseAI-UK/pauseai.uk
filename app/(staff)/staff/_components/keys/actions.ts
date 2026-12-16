"use server";

// The Keys page's Server Action. A public endpoint, so it calls
// requireStaff() before anything else (tests/checks/staff-auth.test.ts).
import { requireStaff } from "@/lib/accounts/auth.server";
import type { FormResult } from "@/lib/form-result";
import { comesOf, servicesOf, type KeyService } from "@/lib/keys/keys";
import { pasteKey } from "@/lib/server/organisation-keys.server";
import { ownText, typedText } from "@/lib/staff-forms";
import { refreshStaff } from "../ui/refresh-staff";

/**
 * A service's card: keeps the key pasted as the organisation's key to it,
 * replacing any, as the admin. A service the organisation's page doesn't
 * ask for, or a key the site makes rather than an admin pastes, is the
 * form's doing, so it throws; a key left blank is refused.
 */
export async function pasteKeyNow(form: FormData): Promise<FormResult<"blank">> {
  const staff = await requireStaff("admin/keys");
  const service = ownText(form, "service");
  const asked: string[] = servicesOf(staff.organisation).filter((each) => comesOf(each) === "pasted");
  if (!asked.includes(service)) throw new Error(`The Keys page asks for no key to ${service}`);
  const key = typedText(form, "key");
  if (!key) return { ok: false, reason: "blank" };
  await pasteKey(service as KeyService, key, staff.email);
  refreshStaff();
  return { ok: true };
}
