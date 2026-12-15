// A postal code, whatever its country calls it: a UK postcode, a US ZIP
// code. How each country's is kept as typed, and shown.
import type { Country } from "./organisations";
import { displayPostcode } from "./postcodes";

/** A ZIP code's five digits, without the four more a ZIP+4 has. */
const zipCode = (typed: string) => /^(\d{5})(?:[- ]?\d{4})?$/.exec(typed)?.[1] ?? null;

const RULES: Record<
  Country,
  {
    kept: (typed: string) => string | null;
    /** As kept, from a spreadsheet's cell, which may have lost what a number would. */
    fromSpreadsheet: (typed: string) => string | null;
    shown: (code: string) => string;
  }
> = {
  // Any postcode, in capitals: whether there's such a postcode is asked of postcodes.io later.
  GB: { kept: (typed) => typed.toUpperCase(), fromSpreadsheet: (typed) => typed.toUpperCase(), shown: displayPostcode },
  US: {
    kept: zipCode,
    // A spreadsheet reads a ZIP code as a number, dropping its leading zeros: "02139" becomes "2139". Every ZIP code
    // has five digits, so three or four, alone or before a ZIP+4's four, can only be one that lost them.
    fromSpreadsheet: (typed) => {
      const short = /^(\d{3,4})(?:-\d{4})?$/.exec(typed)?.[1];
      return short ? short.padStart(5, "0") : zipCode(typed);
    },
    shown: (code) => code,
  },
};

/** A postal code as typed, as one of `country`'s is kept, or null if it can't be one of its. */
export function postalCode(typed: string, country: Country): string | null {
  return RULES[country].kept(typed.trim());
}

/** A postal code from a spreadsheet's cell, as one of `country`'s is kept, with what a spreadsheet loses put back; or null. */
export function postalCodeFromSpreadsheet(typed: string, country: Country): string | null {
  return RULES[country].fromSpreadsheet(typed.trim());
}

/** A postal code as `country` writes its own: "SW1A 1AA", "94103". */
export function postalCodeWords(code: string, country: Country): string {
  return RULES[country].shown(code);
}
