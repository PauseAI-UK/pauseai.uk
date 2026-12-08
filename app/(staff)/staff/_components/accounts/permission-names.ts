import { EVERY_PERMISSION, type Permission } from "@/lib/staff-sections";
import { shellCopy } from "../shell/copy";

/**
 * What someone can open, or is on All for, by name: a section, ticked as
 * a whole, by its heading in the sidebar, and a part by its link there;
 * anything else, such as a permission the audit log kept from before the
 * tree, as it was logged.
 */
export function permissionName(id: string): string {
  const names: Record<string, string> = { ...shellCopy.nav.sections, ...shellCopy.nav.parts };
  return names[id] ?? id;
}

/** `list` in the sidebar's order, each section before its parts, anything else after, as it came. */
export function inSidebarOrder(list: readonly string[]): string[] {
  const at = (id: string) => {
    const place = (EVERY_PERMISSION as readonly string[]).indexOf(id as Permission);
    return place < 0 ? EVERY_PERMISSION.length : place;
  };
  return [...list].sort((a, b) => at(a) - at(b));
}

/** A list of permissionName()s, in the sidebar's order, or `none` for an empty one. */
export const permissionNames = (list: readonly string[], none: string) =>
  list.length ? inSidebarOrder(list).map(permissionName).join(", ") : none;
