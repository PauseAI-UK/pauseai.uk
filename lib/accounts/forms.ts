// Reads the accounts table's forms, and your own page's (lib/staff-forms.ts has the readers every
// form uses).
import { typedText } from "@/lib/staff-forms";
import { PERMISSIONS, type Permission } from "./permissions";
import { NOTIFICATION_PARTS, type NotificationPartId } from "@/lib/email/notification-kinds";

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

/** The parts ticked All for in a Notifications form, each a checkbox named "part:<id>". */
export function partsFrom(form: FormData): NotificationPartId[] {
  return NOTIFICATION_PARTS.filter((part) => form.get(`part:${part}`) !== null);
}

/** The parts a Notifications form says to email about, each a checkbox named "email:<id>". */
export function emailedFrom(form: FormData): NotificationPartId[] {
  return NOTIFICATION_PARTS.filter((part) => form.get(`email:${part}`) !== null);
}
