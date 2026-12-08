import type { Permission } from "./permissions";
import {
  NOTIFICATION_KINDS,
  NOTIFICATION_PARTS,
  type NotificationKind,
  type NotificationKindName,
  type NotificationPartId,
} from "@/lib/email/notification-kinds";
import { canOpen, sectionOf, STAFF_SECTIONS, type StaffSectionId } from "@/lib/staff-sections";

// What someone's choices of All mean. A choice is a part with
// notifications, or a section, which covers every part in it, a part added
// later too. A choice counts only while its tick does: a part's while they
// can open the part, a section's while the whole section is ticked for
// them, which is when the card offers it. One that doesn't count is kept,
// and counts again once its tick is back.

/** What someone can choose All for: a part with notifications, or a section of them. */
export type DealsWith = NotificationPartId | StaffSectionId;

/** The kinds of notification that belong to `part`, in the order they're declared. */
export function kindsIn(part: NotificationPartId): NotificationKindName[] {
  return (Object.keys(NOTIFICATION_KINDS) as NotificationKindName[]).filter(
    (kind) => (NOTIFICATION_KINDS[kind] as NotificationKind).part === part,
  );
}

/** The parts with notifications someone with `permissions` can open, in the sidebar's order. */
export function notificationPartsFor(permissions: readonly Permission[]): NotificationPartId[] {
  return NOTIFICATION_PARTS.filter((part) => canOpen(permissions, part));
}

/** The sections with notifications ticked as a whole in `permissions`, so their heading has an All of its own. */
export function notificationSectionsFor(permissions: readonly Permission[]): StaffSectionId[] {
  return STAFF_SECTIONS.filter(
    (section) => permissions.includes(section) && NOTIFICATION_PARTS.some((part) => sectionOf(part) === section),
  );
}

/** What someone with `permissions` is offered All for: notificationSectionsFor() and notificationPartsFor(). */
export function offeredFor(permissions: readonly Permission[]): DealsWith[] {
  return [...notificationSectionsFor(permissions), ...notificationPartsFor(permissions)];
}

/** Whether a choice of All for `choice` counts for someone with `permissions`. */
export function counts(permissions: readonly Permission[], choice: DealsWith): boolean {
  return choice.includes("/") ? canOpen(permissions, choice as NotificationPartId) : permissions.includes(choice);
}

/** Whether someone with `permissions` and the choices `dealsWith` gets every notification of `part`. */
export function onAllFor(
  permissions: readonly Permission[],
  dealsWith: readonly DealsWith[],
  part: NotificationPartId,
): boolean {
  return [part, sectionOf(part)].some((choice) => dealsWith.includes(choice) && counts(permissions, choice));
}

/** Everything one can choose All for, in the sidebar's order: each section with notifications, then its parts with them. */
export const DEALS_WITH: readonly DealsWith[] = STAFF_SECTIONS.flatMap((section) => {
  const parts = NOTIFICATION_PARTS.filter((part) => sectionOf(part) === section);
  return parts.length ? [section, ...parts] : [];
});
