import type { Permission } from "./permissions";
import {
  kindPermission,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_KINDS,
  type NotificationCategory,
  type NotificationKind,
  type NotificationKindName,
} from "@/lib/email/notification-kinds";

// Who can deal with which category of notification. Someone can deal with
// a category only if they can open the page of every kind in it, so nothing
// is theirs that they couldn't open.

/** The kinds of notification in `category`, in the order they're declared. */
export function kindsIn(category: NotificationCategory): NotificationKindName[] {
  return (Object.keys(NOTIFICATION_KINDS) as NotificationKindName[]).filter((kind) =>
    (NOTIFICATION_KINDS[kind] as NotificationKind).categories.includes(category),
  );
}

/** The permissions needed to open the page of every kind in `category`, in no order. */
function categoryNeeds(category: NotificationCategory): Permission[] {
  const needs = kindsIn(category)
    .map(kindPermission)
    .filter((needed): needed is Permission => needed !== undefined && needed !== "own");
  return [...new Set(needs)];
}

/** Whether someone with `permissions` can open the page of every kind in `category`. */
export function canDealWith(category: NotificationCategory, permissions: readonly Permission[]): boolean {
  return categoryNeeds(category).every((needed) => permissions.includes(needed));
}

/** The categories someone with `permissions` can deal with, in their order. */
export function categoriesFor(permissions: readonly Permission[]): NotificationCategory[] {
  return NOTIFICATION_CATEGORIES.filter((category) => canDealWith(category, permissions));
}

/**
 * The categories with notifications that can be someone's without their
 * being notified about all of the category: about a mailing, campaign or
 * broadcast they watch.
 */
export const CATEGORIES_WITH_OWN: NotificationCategory[] = NOTIFICATION_CATEGORIES.filter((category) =>
  Object.values(NOTIFICATION_KINDS).some(
    (kind: NotificationKind) => kind.categories.includes(category) && kind.watched,
  ),
);
