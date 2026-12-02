// Reads the accounts table's forms, and your own page's (lib/staff-forms.ts has the readers every
// form uses).
import { typedText } from "@/lib/staff-forms";
import { PERMISSIONS, type Permission } from "./permissions";
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from "@/lib/email/notification-kinds";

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

/** The categories of notification ticked in a form of what someone deals with, each a checkbox named "category:<name>". */
export function categoriesFrom(form: FormData): NotificationCategory[] {
  return NOTIFICATION_CATEGORIES.filter((category) => form.get(`category:${category}`) !== null);
}

/** The categories a Notifications form says to email about, each a checkbox named "email:<category>". */
export function emailedFrom(form: FormData): NotificationCategory[] {
  return NOTIFICATION_CATEGORIES.filter((category) => form.get(`email:${category}`) !== null);
}
