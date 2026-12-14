import "server-only";
import type { PlacesLookup } from "@/lib/import-run-types";
import { looksUpPlaces, regionsOf, type Organisation } from "@/lib/organisations";
import { query, type Queryable } from "@/lib/server/db.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { officialConstituency } from "@/lib/politicians/constituencies";
import { isOutcode } from "./signup-csv";
import {
  placeForOutcode,
  placeNamed,
  placesForPostcodes,
  POSTCODES_AT_ONCE,
  type FoundPlace,
} from "@/lib/server/outside-services/postcodes.server";
import { problem } from "@/lib/server/problems.server";
import { supporterProblems } from "./copy";

// Where an organisation's supporters are (the supporter_place view), worked
// out once and kept, at the end of each Luma import (luma-import.server.ts)
// and of an upload of sign-ups. For a UK organisation, each postcode and
// town they or their events gave, and each postcode's constituency, are
// looked up at postcodes.io. A run looks up a few hundred postcodes and a
// few dozen towns, so a big import catches up over a few hours rather than
// holding up one run. For a country whose postal codes are loaded whole
// (./postal-codes.server.ts), a postal code is in that list already, and a
// town is found in it.

/** How many postcodes and towns a run looks up, at most. */
const POSTCODES_A_RUN = 5 * POSTCODES_AT_ONCE;
const TOWNS_A_RUN = 40;

/** The towns supporters gave, or their events were in, that haven't been looked up yet, as named_places names one. */
const TOWNS_TO_LOOK_UP = `SELECT DISTINCT lower(trim(city)) AS name FROM (
    SELECT city FROM supporter_contact WHERE source <> 'luma' UNION SELECT city FROM luma_events
  ) c
  WHERE c.city IS NOT NULL AND trim(c.city) <> ''
    AND NOT EXISTS (SELECT 1 FROM named_places n WHERE n.name = lower(trim(c.city)))`;

/**
 * Finds the towns not yet looked up in the organisation's list of postal
 * codes, and stores each: a town written with its region, by the region's
 * name or its code ("Lexington, Kentucky", "Austin, TX"), is at the middle
 * of that place's codes in that region. One written without a region, or
 * that the list hasn't, is stored as not found. Nothing is stored while the
 * list is empty, as it is until its import first runs. Says how many it
 * stored.
 */
async function findTownsInPostalCodes(organisation: Organisation, db?: Queryable): Promise<number> {
  const regions = Object.entries(regionsOf(organisation).names);
  const stored = await query(
    `WITH towns AS (${TOWNS_TO_LOOK_UP} AND EXISTS (SELECT 1 FROM postcode_places)),
     found AS (
       SELECT t.name, avg(p.latitude) AS latitude, avg(p.longitude) AS longitude, min(p.place) AS place, r.code AS region
       FROM towns t
         JOIN unnest($1::text[], $2::text[]) AS r (code, written)
           ON r.written = btrim(substring(t.name FROM ',([^,]*)$'))
         JOIN postcode_places p
           ON lower(p.place) = btrim(substring(t.name FROM '^(.*),[^,]*$')) AND p.region = r.code
       WHERE p.latitude IS NOT NULL
       GROUP BY t.name, r.code
     )
     INSERT INTO named_places (name, latitude, longitude, place, region)
     SELECT t.name, f.latitude, f.longitude, f.place, f.region FROM towns t LEFT JOIN found f USING (name)
     ON CONFLICT DO NOTHING RETURNING name`,
    [
      regions.flatMap(([code]) => [code, code]),
      regions.flatMap(([code, name]) => [code.toLowerCase(), name.toLowerCase()]),
    ],
    db,
  );
  return stored.length;
}

/** Stores a town found, or that there's none, under its name. */
async function storeTown(name: string, found: FoundPlace | null, db?: Queryable) {
  await query(
    `INSERT INTO named_places (name, latitude, longitude, place, region) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
    [name, found?.latitude ?? null, found?.longitude ?? null, found?.place ?? null, found?.region ?? null],
    db,
  );
}

/**
 * Stores a postcode found, with its constituency by its official name
 * (lib/politicians/constituencies.ts), or that there's none, over what an
 * earlier lookup stored.
 */
async function storePostcode(postcode: string, found: FoundPlace | null, db?: Queryable) {
  await query(
    `INSERT INTO postcode_places (postcode, latitude, longitude, place, region, constituency, constituency_checked)
     VALUES ($1, $2, $3, $4, $5, $6, true)
     ON CONFLICT (org_id, postcode) DO UPDATE SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
       place = EXCLUDED.place, region = EXCLUDED.region, constituency = EXCLUDED.constituency,
       constituency_checked = true, looked_up_at = now()`,
    [
      postcode,
      found?.latitude ?? null,
      found?.longitude ?? null,
      found?.place ?? null,
      found?.region ?? null,
      found?.constituency ? officialConstituency(found.constituency) : null,
    ],
    db,
  );
}

/**
 * Looks up the postcodes supporters gave and the towns they gave or their
 * events were in that haven't been looked up yet, and stores what
 * postcodes.io says of each. If postcodes.io fails, stops and says so,
 * keeping what it stored; the next run carries on. For an organisation
 * whose places aren't looked up there, finds its towns in its list of
 * postal codes. In `db`, a run's transaction, if given.
 */
export async function lookUpPlaces(db?: Queryable): Promise<PlacesLookup> {
  const result: PlacesLookup = { postcodes: 0, towns: 0, failed: false };
  const organisation = await currentOrganisation();
  if (!looksUpPlaces(organisation)) return { ...result, towns: await findTownsInPostalCodes(organisation, db) };
  const postcodes = (
    await query<{ postcode: string }>(
      `SELECT DISTINCT upper(replace(c.postcode, ' ', '')) AS postcode FROM supporter_contact c
       WHERE c.postcode IS NOT NULL AND upper(replace(c.postcode, ' ', '')) <> ''
         AND NOT EXISTS (
           SELECT 1 FROM postcode_places p WHERE p.postcode = upper(replace(c.postcode, ' ', '')) AND p.constituency_checked
         )
       ORDER BY 1 LIMIT $1`,
      [POSTCODES_A_RUN],
      db,
    )
  ).map((row) => row.postcode);
  const towns = (await query<{ name: string }>(`${TOWNS_TO_LOOK_UP} ORDER BY 1 LIMIT $1`, [TOWNS_A_RUN], db)).map(
    (row) => row.name,
  );
  try {
    for (let i = 0; i < postcodes.length; i += POSTCODES_AT_ONCE) {
      const found = await placesForPostcodes(postcodes.slice(i, i + POSTCODES_AT_ONCE));
      for (const [postcode, place] of found) {
        // A bulk lookup doesn't know a postcode's first half alone, which is enough to say roughly where someone is.
        await storePostcode(postcode, place ?? (isOutcode(postcode) ? await placeForOutcode(postcode) : null), db);
      }
      result.postcodes += found.size;
    }
    for (const town of towns) {
      await storeTown(town, await placeNamed(town), db);
      result.towns++;
    }
  } catch (error) {
    problem(supporterProblems.placesFailed(), error);
    result.failed = true;
  }
  return result;
}
