import { shellCopy } from "../shell/copy";
import { accountsCopy } from "./copy";

/**
 * What someone can open, or is on All for, by name: a part by its name in
 * the sidebar, a section as all of it; anything else, such as a permission
 * the audit log kept from before the tree, as it was logged.
 */
export function permissionName(id: string): string {
  const parts: Record<string, string> = shellCopy.nav.parts;
  const sections: Record<string, string> = shellCopy.nav.sections;
  if (parts[id]) return parts[id];
  return sections[id] ? accountsCopy.accounts.wholeSection(sections[id]) : id;
}

/** A list of permissionName()s, or that there are none. */
export const permissionNames = (list: readonly string[], none: string) =>
  list.length ? list.map(permissionName).join(", ") : none;
