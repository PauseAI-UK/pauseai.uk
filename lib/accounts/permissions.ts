// What a staff account can open: the sections and parts of the staff site
// an admin ticked for it (lib/staff-sections.ts). Any pauseai.uk address can
// log in, and gets an account (lib/accounts/staff-accounts.server.ts) with
// NEW_ACCOUNT ticked on its first login.
import { EVERY_PERMISSION, type Permission, STAFF_SECTIONS } from "@/lib/staff-sections";

export type { Permission } from "@/lib/staff-sections";

/** What a new account can open, as the table's default for the column has it too. */
export const NEW_ACCOUNT: readonly Permission[] = ["outreach/press", "politicians/asks"];

/**
 * Ticks as an account keeps them: each once, a part under a ticked section
 * left out, as the section opens it, in the table's order: alphabetical.
 */
export function kept(permissions: readonly Permission[]): Permission[] {
  const sections = STAFF_SECTIONS.filter((section) => permissions.includes(section));
  return EVERY_PERMISSION.filter(
    (one) => permissions.includes(one) && !sections.some((section) => one.startsWith(`${section}/`)),
  ).sort();
}

/** Who added an account its first login made. */
export const ADDED_BY_LOGIN = "login";

/** Exactly an address at pauseai.uk: not a subdomain, and not anything else. */
export function isStaffEmail(email: string): boolean {
  return /^[^\s@]+@pauseai\.uk$/i.test(email);
}
