import "server-only";
import type { PlacesLookup } from "@/lib/import-run-types";
import { placeSourceOf, regionsOf, type Organisation, type PlaceSource } from "@/lib/organisations";
import { query, type Queryable } from "@/lib/server/db.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { officialConstituency } from "@/lib/politicians/constituencies";
import { isOutcode } from "@/lib/postcodes";
import {
  placeFor,
  placeForOutcode,
  placeNamed,
  placesForPostcodes,
  POSTCODES_AT_ONCE,
  type FoundPlace,
} from "@/lib/server/outside-services/postcodes.server";
import { problem } from "@/lib/server/problems.server";
import { cityPlace } from "./cities";
import { cityNamed, countryName } from "./cities.server";
import { supporterProblems } from "./problems-copy";
import { placeInPostalCodeList } from "./postal-codes.server";

// Where an organisation's supporters are (the supporter_place view), worked
// out once and kept, at the end of each Luma import (luma-import.server.ts)
// and of an upload of sign-ups, and where the supporters list's Near filter
// is. Each place source (PLACE_SOURCES, lib/organisations.ts) is a class
// here that says how. At postcodes.io, the UK's, each postcode and town
// they or their events gave, and each postcode's constituency, are looked
// up: a run looks up a few hundred postcodes and a few dozen towns, so a big
// import catches up over a few hours rather than holding up one run. In a
// list of postal codes loaded whole (./postal-codes.server.ts), a postal code
// is there already, and a town is found in it; its Near filter finds a
// city anywhere in the world too, by its name, in the list of the world's
// cities (./cities.server.ts).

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
 * of that place's codes in that region, its name compared as placeKey()
 * writes it, or by a nickname (PLACE_NICKNAMES), and with the region said
 * once even if it's said twice. One written without a region, or
 * that the list hasn't, is stored as not found. Nothing is stored while the
 * list is empty, as it is until its import first runs. Says how many it
 * stored.
 */
async function findTownsInPostalCodes(organisation: Organisation, db?: Queryable): Promise<number> {
  const regions = Object.entries(regionsOf(organisation).names);
  const written = `unnest($1::text[], $2::text[])`;
  const stored = await query(
    `WITH towns AS (${TOWNS_TO_LOOK_UP} AND EXISTS (SELECT 1 FROM postcode_places)),
     -- Each town written with a region, split into the town and the region's code.
     split AS (
       SELECT t.name, r.code, btrim(substring(t.name FROM '^(.*),[^,]*$')) AS town
       FROM towns t JOIN ${written} AS r (code, written) ON r.written = btrim(substring(t.name FROM ',([^,]*)$'))
     ),
     -- A town that already ends with the same region, as "lexington, ky" before "kentucky", without it.
     bare AS (
       SELECT s.name, s.code, CASE WHEN EXISTS (
           SELECT 1 FROM ${written} AS r (code, written)
           WHERE r.code = s.code AND r.written = btrim(substring(s.town FROM ',([^,]*)$'))
         ) THEN btrim(substring(s.town FROM '^(.*),[^,]*$')) ELSE s.town END AS town
       FROM split s
     ),
     keyed AS (
       SELECT b.name, b.code, coalesce(n.place, ${placeKey("b.town")}) AS key
       FROM bare b LEFT JOIN unnest($3::text[], $4::text[]) AS n (nickname, place) ON n.nickname = ${placeKey("b.town")}
     ),
     found AS (
       SELECT k.name, avg(p.latitude) AS latitude, avg(p.longitude) AS longitude, min(p.place) AS place, k.code AS region
       FROM keyed k JOIN postcode_places p ON ${placeKey("p.place")} = k.key AND p.region = k.code
       WHERE p.latitude IS NOT NULL
       GROUP BY k.name, k.code
     )
     INSERT INTO named_places (name, latitude, longitude, place, region)
     SELECT t.name, f.latitude, f.longitude, f.place, f.region FROM towns t LEFT JOIN found f USING (name)
     ON CONFLICT DO NOTHING RETURNING name`,
    [
      regions.flatMap(([code]) => [code, code]),
      regions.flatMap(([code, name]) => [code.toLowerCase(), name.toLowerCase()]),
      Object.keys(PLACE_NICKNAMES),
      Object.values(PLACE_NICKNAMES),
    ],
    db,
  );
  return stored.length;
}

/**
 * A place's name as two ways of writing it are compared, in SQL: lower case,
 * with St., Ft. and Mt. at its start as Saint, Fort and Mount, and only its
 * letters and digits, so "St. Louis" is "Saint Louis", and "Lee's Summit" is
 * "Lees Summit".
 */
function placeKey(name: string): string {
  const spelt = [
    ["st", "saint"],
    ["ft", "fort"],
    ["mt", "mount"],
  ].reduce((sql, [short, long]) => `regexp_replace(${sql}, '^${short}\\.?\\s+', '${long} ')`, `lower(${name})`);
  return `regexp_replace(${spelt}, '[^a-z0-9]', '', 'g')`;
}

/** What people call a place, by placeKey(), and the name it has in the list of postal codes, the same way. */
const PLACE_NICKNAMES: Record<string, string> = {
  nyc: "newyork",
  newyorkcity: "newyork",
  washingtondc: "washington",
  la: "losangeles",
  sf: "sanfrancisco",
};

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

/** Where a place source finds places, and how a run looks up what it has waiting. */
abstract class SourceOfPlaces {
  /**
   * Where what's typed in `organisation`'s Near filter is, a postal code as
   * its country types one, or a town where the source knows one by its
   * name: null for nowhere it knows, "failed" when it couldn't say.
   */
  abstract find(typed: string, organisation: Organisation): Promise<FoundPlace | null | "failed">;

  /** Looks up, or finds, the places the organisation's supporters gave that aren't known yet, in `db` if given. */
  abstract lookUpPending(organisation: Organisation, db?: Queryable): Promise<PlacesLookup>;
}

/** postcodes.io, asked for each postcode and town as it comes. */
class PostcodesIo extends SourceOfPlaces {
  find(typed: string): Promise<FoundPlace | null | "failed"> {
    return placeFor(typed);
  }

  /**
   * Looks up the postcodes supporters gave and the towns they gave or their
   * events were in that haven't been looked up yet, and stores what
   * postcodes.io says of each. If postcodes.io fails, stops and says so,
   * keeping what it stored; the next run carries on.
   */
  async lookUpPending(organisation: Organisation, db?: Queryable): Promise<PlacesLookup> {
    const result: PlacesLookup = { postcodes: 0, towns: 0, failed: false };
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
}

/**
 * Where a city called `typed` is (cityNamed()), as `organisation`'s Near
 * filter finds a place, named as the form that offers it says which city
 * it is (cityPlace()): "Vancouver, Washington, United States".
 */
function placeOfCityNamed(typed: string, organisation: Organisation): FoundPlace | null {
  const city = cityNamed(typed, organisation.country, regionsOf(organisation).names);
  return (
    city && {
      latitude: city.latitude,
      longitude: city.longitude,
      place: `${city.name}, ${cityPlace(city, countryName(city.country))}`,
      region: null,
    }
  );
}

/** The organisation's list of its country's postal codes, loaded whole, which has every code already. */
class PostalCodeList extends SourceOfPlaces {
  /** One of the list's postal codes, or else a city anywhere in the world, by its name. */
  async find(typed: string, organisation: Organisation): Promise<FoundPlace | null> {
    return (await placeInPostalCodeList(typed, organisation.country)) ?? placeOfCityNamed(typed, organisation);
  }

  /** Finds the towns not yet looked up in the list. Its postal codes need nothing. */
  async lookUpPending(organisation: Organisation, db?: Queryable): Promise<PlacesLookup> {
    return { postcodes: 0, towns: await findTownsInPostalCodes(organisation, db), failed: false };
  }
}

const SOURCES: Record<PlaceSource, SourceOfPlaces> = {
  "postcodes-io": new PostcodesIo(),
  "postal-code-list": new PostalCodeList(),
};

/**
 * Looks up where the places the organisation's supporters gave are, those
 * not yet known, from its place source, in `db`, a run's transaction, if
 * given.
 */
export async function lookUpPlaces(db?: Queryable): Promise<PlacesLookup> {
  const organisation = await currentOrganisation();
  return SOURCES[placeSourceOf(organisation)].lookUpPending(organisation, db);
}

/**
 * Where what's typed in an organisation's supporters list's Near filter is,
 * found by its place source: null for nowhere it knows, "failed" when it
 * couldn't say.
 */
export function findPlace(typed: string, organisation: Organisation): Promise<FoundPlace | null | "failed"> {
  return SOURCES[placeSourceOf(organisation)].find(typed, organisation);
}
