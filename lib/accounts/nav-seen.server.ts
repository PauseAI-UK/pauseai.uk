import "server-only";
import { now } from "@/lib/now";
import type { Permission } from "./permissions";
import { NEW_FOR_DAYS, partOf, partsFor, type StaffPartId } from "@/lib/staff-sections";
import { query } from "@/lib/server/db.server";

// The "new" tag on the staff navigation: a row for each account and part,
// with when they first saw it. A part added to the tree has none, so it's
// new to whoever sees it next. An account with no rows at all is new
// itself, and its parts are marked as seen when they went live, or long
// since for a part whose entry doesn't say (StaffPart's `added`).

/** Long before any part, for an account's first parts. */
const LONG_AGO = "2000-01-01";

/**
 * When an account first saw a part it has no row for: now, or on the
 * account's first sight of the navigation, the day the part went live
 * (`added`), or long ago.
 */
export function firstSeen(at: Date, firstSight: boolean, added: string | undefined): Date {
  return firstSight ? new Date(added ?? LONG_AGO) : at;
}

/** Which of the parts `email` can open first showed to them in the last few days, noting any they haven't seen. */
export async function newPartsFor(email: string, permissions: readonly Permission[]): Promise<StaffPartId[]> {
  const pages = partsFor(permissions);
  const seen = await query<{ page: StaffPartId; at: Date }>(
    `SELECT page, first_seen_at AS at FROM staff_nav_seen WHERE email = $1`,
    [email],
  );
  const at = now();
  const known = new Set(seen.map((row) => row.page));
  const fresh = pages
    .filter((page) => !known.has(page))
    .map((page) => ({ page, at: firstSeen(at, seen.length === 0, partOf(page).added) }));
  if (fresh.length) {
    await query(
      `INSERT INTO staff_nav_seen (email, page, first_seen_at)
       SELECT $1, unnest($2::text[]), unnest($3::timestamptz[]) ON CONFLICT DO NOTHING`,
      [email, fresh.map((row) => row.page), fresh.map((row) => row.at.toISOString())],
    );
  }
  const since = at.getTime() - NEW_FOR_DAYS * 24 * 60 * 60_000;
  const recent = [...seen, ...fresh].filter((row) => row.at.getTime() > since).map((row) => row.page);
  return pages.filter((page) => recent.includes(page));
}
