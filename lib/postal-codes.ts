// A postal code, whatever its country calls it: a UK postcode, a US ZIP
// code. How each country's is kept as typed, and shown.
import type { Country } from "./organisations";
import { displayPostcode } from "./postcodes";

const RULES: Record<Country, { kept: (typed: string) => string | null; shown: (code: string) => string }> = {
  // Any postcode, in capitals: whether there's such a postcode is asked of postcodes.io later.
  GB: { kept: (typed) => typed.toUpperCase(), shown: displayPostcode },
  // A ZIP code's five digits, without the four more a ZIP+4 has.
  US: { kept: (typed) => /^(\d{5})(?:[- ]?\d{4})?$/.exec(typed)?.[1] ?? null, shown: (code) => code },
};

/** A postal code as typed, as one of `country`'s is kept, or null if it can't be one of its. */
export function postalCode(typed: string, country: Country): string | null {
  return RULES[country].kept(typed.trim());
}

/** A postal code as `country` writes its own: "SW1A 1AA", "94103". */
export function postalCodeWords(code: string, country: Country): string {
  return RULES[country].shown(code);
}
