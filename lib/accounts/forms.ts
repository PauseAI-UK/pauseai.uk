// Reads the accounts table's forms (lib/staff-forms.ts has the readers every
// form uses).
import { typedText } from "@/lib/staff-forms";
import { PERMISSIONS, type Permission } from "./permissions";

export type PermissionsForm = { email: string; permissions: Permission[] };

/**
 * One account, as the accounts table sends it for each change: whose, as
 * typed for someone new, so maybe no address at all, which saving it
 * refuses; and each permission's checkbox, named "permission:<name>",
 * ticked or not.
 */
export function permissionsFrom(form: FormData): PermissionsForm {
  const email = typedText(form, "email").toLowerCase();
  return { email, permissions: PERMISSIONS.filter((permission) => form.get(`permission:${permission}`) !== null) };
}
