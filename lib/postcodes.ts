// Postcodes as people type them, compared and shown.

/** "sw1a 1aa " → "SW1A1AA", for comparing postcodes. */
export function normalisePostcode(postcode: string): string {
  return postcode.replace(/\s+/g, "").toUpperCase();
}

/** "sw1a1aa" → "SW1A 1AA", the way postcodes are written: the inward part is the last three characters. */
export function displayPostcode(postcode: string): string {
  const bare = normalisePostcode(postcode);
  return bare.length > 3 ? `${bare.slice(0, -3)} ${bare.slice(-3)}` : bare;
}

/** The first half of a UK postcode alone: "SE15", "M1", "EC1A". */
const OUTCODE_PATTERN = /^[A-Z]{1,2}\d[A-Z\d]?$/;

/** Whether a postcode, without its spaces, is only its first half. */
export function isOutcode(postcode: string): boolean {
  return OUTCODE_PATTERN.test(normalisePostcode(postcode));
}
