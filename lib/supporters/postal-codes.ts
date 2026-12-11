// A country's postal codes as a list, for a country whose codes are loaded
// whole (./postal-codes.server.ts): each one's place, and how GeoNames'
// file of them is read.

/** A postal code in the list: its place's name, the region it's in, such as a US state, by its code, and where it is. */
export type ListedPostalCode = {
  code: string;
  place: string;
  region: string | null;
  latitude: number;
  longitude: number;
};

/**
 * The postal codes in one of GeoNames' country files
 * (https://download.geonames.org/export/zip/, its readme.txt): a line each,
 * its fields between tabs, of which the second is the code, the third its
 * place's name, the fifth its first-level region's code, such as a state's,
 * and the tenth and eleventh where it is. Each code is given as it's kept,
 * without spaces and in capitals. A code the file has twice, for two
 * places, is its first. A line without a code or a position isn't one.
 */
export function readPostalCodes(file: string): ListedPostalCode[] {
  const codes = new Map<string, ListedPostalCode>();
  for (const line of file.split("\n")) {
    const fields = line.split("\t");
    const [, written = "", place = "", , region = ""] = fields;
    // As a code is kept: without the space some countries write in theirs, as Sweden does ("624 66"), in capitals.
    const code = written.replace(/\s+/g, "").toUpperCase();
    const [latitude, longitude] = [fields[9], fields[10]].map((field) => (field ? Number(field) : NaN));
    if (!code || Number.isNaN(latitude) || Number.isNaN(longitude) || codes.has(code)) continue;
    codes.set(code, { code, place, region: region || null, latitude, longitude });
  }
  return [...codes.values()];
}
