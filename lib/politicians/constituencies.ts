import constituencies from "./constituencies.json";
import type { Nation } from "./filters";

// The 650 Westminster constituencies from 4 July 2024, by their official
// code, with their official names: the ONS's "Westminster Parliamentary
// Constituencies (July 2024) Names and Codes in the UK (V2)",
// https://www.data.gov.uk/dataset/90293fcf-9268-4a1a-be3d-d4a20d314604,
// fetched 14 Oct 2026. Airtable spells the constituencies this way.
//
// postcodes.io gives each postcode's constituency code as well as its name,
// and its names don't always match: it spells Montgomeryshire and Glyndŵr
// without the circumflex. So postcodes are matched to MPs by code, through
// this list. Replace it after the next boundary review.
const NAMES: Readonly<Record<string, string>> = constituencies;

/** The official name of the constituency with this code, if it's one. */
export function constituencyName(code: string): string | undefined {
  return Object.hasOwn(NAMES, code) ? NAMES[code] : undefined;
}

/**
 * A postcode's constituency by its official name: the name for the code
 * postcodes.io gives with it, else postcodes.io's own name.
 */
export function officialConstituency(found: { name: string; code?: string }): string {
  return (found.code !== undefined && constituencyName(found.code)) || found.name;
}

/** Whether this is a constituency's official name, exactly. */
export function isOfficialName(name: string): boolean {
  return OFFICIAL.has(name);
}

const OFFICIAL = new Set(Object.values(NAMES));

/** Each nation by the start of its constituencies' codes. */
const NATION_BY_CODE: Readonly<Record<string, Nation>> = {
  E14: "england",
  W07: "wales",
  S14: "scotland",
  N05: "northern-ireland",
};

const CODES = new Map(Object.entries(NAMES).map(([code, name]) => [name, code]));

/** The nation a constituency with this official name is in, if it's one. */
export function constituencyCountry(name: string): Nation | undefined {
  const code = CODES.get(name);
  return code ? NATION_BY_CODE[code.slice(0, 3)] : undefined;
}
