// Reads the accounts table's forms, and your own page's (lib/staff-forms.ts has the readers every
// form uses).
import { typedText } from "@/lib/staff-forms";
import type { Permission } from "./permissions";
import { DEALS_WITH, type DealsWith } from "./deals-with";
import { NOTIFICATION_PARTS, type NotificationPartId } from "@/lib/email/notification-kinds";
import { EVERY_PERMISSION } from "@/lib/staff-sections";

/** The sections and parts ticked on a Permissions card, each a checkbox named "permission:<id>". */
export function permissionsFrom(form: FormData): Permission[] {
  return EVERY_PERMISSION.filter((one) => form.get(`permission:${one}`) !== null);
}

/** Add staff's form: the address typed, which may be none at all, which adding refuses. */
export const addedFrom = (form: FormData): string => typedText(form, "email").toLowerCase();

/** The sections and parts ticked All for in a Notifications form, each a checkbox named "part:<id>". */
export function partsFrom(form: FormData): DealsWith[] {
  return DEALS_WITH.filter((choice) => form.get(`part:${choice}`) !== null);
}

/** The parts a Notifications form says to email about, each a checkbox named "email:<id>". */
export function emailedFrom(form: FormData): NotificationPartId[] {
  return NOTIFICATION_PARTS.filter((part) => form.get(`email:${part}`) !== null);
}
