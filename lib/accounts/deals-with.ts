import type { Permission } from "./permissions";
import {
  NOTIFICATION_KINDS,
  NOTIFICATION_PARTS,
  type NotificationKind,
  type NotificationKindName,
  type NotificationPartId,
} from "@/lib/email/notification-kinds";
import { canOpen } from "@/lib/staff-sections";

// Which parts' notifications someone can choose All for: those of the parts
// they can open, so nothing is theirs that they couldn't open.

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
