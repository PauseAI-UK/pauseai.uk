// What a staff account may do beyond the pages about politicians and
// campaigns. Any pauseai.uk address can log in, and gets an account
// (lib/accounts/staff-accounts.server.ts) with none of these on its first login.

// In the order forms list them.
export const PERMISSIONS = ["supporters", "admin"] as const;
/** 'supporters' sees supporters; 'admin' adds and removes accounts and sets permissions, and has every other permission too. */
export type Permission = (typeof PERMISSIONS)[number];

/** Every permission, in the order the table keeps an account's: alphabetical. */
const EVERY = [...PERMISSIONS].sort();

/**
 * The permissions an account has, from those it was given: admin brings
 * every other with it, so an admin can open every page and deal with every
 * category of notification; any others as they are.
 */
export function held(permissions: readonly Permission[]): Permission[] {
  return permissions.includes("admin") ? [...EVERY] : [...permissions];
}

/** held(), in SQL, of the permissions in `column`, for a query that reads them or checks one. */
export const heldSql = (column: string) =>
  `CASE WHEN 'admin' = ANY(${column}) THEN ARRAY[${EVERY.map((one) => `'${one}'`).join(", ")}] ELSE ${column} END`;

/** Who added an account its first login made. */
export const ADDED_BY_LOGIN = "login";

/** Exactly an address at pauseai.uk: not a subdomain, and not anything else. */
export function isStaffEmail(email: string): boolean {
  return /^[^\s@]+@pauseai\.uk$/i.test(email);
}

export function isPermission(value: string): value is Permission {
  return (PERMISSIONS as readonly string[]).includes(value);
}
