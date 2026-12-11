import "server-only";
import { query, type Queryable } from "@/lib/server/db.server";
import type { Country } from "@/lib/organisations";
import { postalCode } from "@/lib/postal-codes";
import type { FoundPlace } from "@/lib/server/outside-services/postcodes.server";
import type { ListedPostalCode } from "./postal-codes";

// An organisation's list of its country's postal codes, for a country whose
// codes are loaded whole (lib/jobs/postal-codes-import.server.ts): each a
// row of postcode_places, as a UK postcode looked up at postcodes.io is
// (./places.server.ts), with where it is. A form that must have a real
// postal code checks it against the list.

/**
 * Whether `code` is in the organisation's list of postal codes. Any code
 * is, while the list is empty, as it is until its import first runs.
 */
export async function inPostalCodeList(code: string): Promise<boolean> {
  const [{ listed }] = await query<{ listed: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM postcode_places WHERE postcode = $1)
       OR NOT EXISTS (SELECT 1 FROM postcode_places) AS listed`,
    [code],
  );
  return listed;
}

/**
 * Where a postal code typed in `country`'s way is, from the organisation's
 * list, as the supporters list's Near filter finds a place: null for one
 * that isn't a postal code, or isn't in the list.
 */
export async function placeInPostalCodeList(typed: string, country: Country): Promise<FoundPlace | null> {
  const code = postalCode(typed, country);
  if (!code) return null;
  const [found] = await query<FoundPlace>(
    `SELECT latitude, longitude, place, country FROM postcode_places WHERE postcode = $1 AND latitude IS NOT NULL`,
    [code],
  );
  return found ?? null;
}

/**
 * Writes `codes` into the organisation's list: each new one added, and each
 * whose place or position has changed updated. One the list has and `codes`
 * hasn't stays. Says how many of each, in `db`, a run's transaction.
 */
export async function storePostalCodes(
  codes: ListedPostalCode[],
  db: Queryable,
): Promise<{ added: number; changed: number }> {
  // xmax is 0 on a row this statement inserted, and the transaction's ID on one it updated.
  const written = await query<{ added: boolean }>(
    `INSERT INTO postcode_places (postcode, latitude, longitude, place, country)
     SELECT * FROM unnest($1::text[], $2::float8[], $3::float8[], $4::text[], $5::text[])
     ON CONFLICT (postcode, org_id) DO UPDATE SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
       place = EXCLUDED.place, country = EXCLUDED.country, looked_up_at = now()
     WHERE (postcode_places.latitude, postcode_places.longitude, postcode_places.place, postcode_places.country)
       IS DISTINCT FROM (EXCLUDED.latitude, EXCLUDED.longitude, EXCLUDED.place, EXCLUDED.country)
     RETURNING (xmax = 0) AS added`,
    [
      codes.map((each) => each.code),
      codes.map((each) => each.latitude),
      codes.map((each) => each.longitude),
      codes.map((each) => each.place),
      codes.map((each) => each.region),
    ],
    db,
  );
  const added = written.filter((row) => row.added).length;
  return { added, changed: written.length - added };
}
