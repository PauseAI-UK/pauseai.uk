// Phone numbers: the one rule for what a typed number is, kept in the
// international form every number is stored in, and how the staff pages
// show one, so every number reads the same. Links, downloads and vCards
// keep the international form, which phones and apps need. Each country's
// rules are Google's phone number library's (libphonenumber-js).
import {
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
  validatePhoneNumberLength,
  type CountryCode,
  type PhoneNumber as ParsedNumber,
} from "libphonenumber-js";
import type { Country } from "./organisations";

/**
 * The international form: +, the country code, then the number, digits alone,
 * at most fifteen (E.164). The database's `phone` domain is the same rule,
 * which refuses any other number in a column that holds one, as a test checks.
 */
const INTERNATIONAL = /^\+[1-9]\d{6,14}$/;

/**
 * A number in international format. Only phoneNumber() and isInternational()
 * make one, so code that keeps a number, which takes this, can't be handed
 * one as typed.
 */
export type PhoneNumber = string & { readonly brand: unique symbol };

/**
 * Whether a number is in international format, as it's stored, and as
 * WhatsApp and CiviCRM's check take it.
 */
export function isInternational(number: string): number is PhoneNumber {
  return INTERNATIONAL.test(number);
}

/**
 * A number as typed, read by `country`'s rules, or none if it can't be
 * one: it has something else in it, such as a ? for a digit a paper form
 * didn't show, or an extension, or it's the wrong length for its country.
 *
 * A number as long as its country's get is taken as it is, as nothing can
 * say whether anyone has it, and the library's list of the ranges in use
 * is always a little behind. A shorter one, which few numbers are, has to
 * be in a range the library knows: otherwise seven digits of a local
 * number would pass for one of the UK's few seven-digit numbers, and
 * "07700 9001" for a nine-digit one that starts with 0.
 */
function read(typed: string, country: CountryCode): ParsedNumber | null {
  const parsed = parsePhoneNumberFromString(typed, country);
  if (!parsed || parsed.ext || !parsed.isPossible()) return null;
  return isFullLength(parsed) || parsed.isValid() ? parsed : null;
}

/** Whether a number is as long as its country's numbers get: a digit more would be too long. */
function isFullLength(parsed: ParsedNumber): boolean {
  return validatePhoneNumberLength(`${parsed.number}0`) === "TOO_LONG";
}

/** Whether the library knows the groups a number is written in, in its own country. */
function hasGroups(parsed: ParsedNumber): boolean {
  return parsed.formatNational() !== parsed.nationalNumber;
}

/**
 * A number as typed, in international format, or null if it can't be read
 * as one. One typed with no country code is read as one of `country`'s, so
 * a UK number from 0 gets +44, and ten digits in the US get +1. Spaces,
 * brackets, dots and dashes go.
 */
export function phoneNumber(typed: string, country: CountryCode): PhoneNumber | null {
  return (read(typed, country)?.number as PhoneNumber | undefined) ?? null;
}

/** The country with the code `code`, such as "NO", if the library knows how its numbers are written. */
export const phoneCountry = (code: string): CountryCode | null => (isSupportedCountry(code) ? code : null);

/** What a number of the country with the code `code` starts with from abroad, such as "+47", or null for one the library doesn't know. */
export function callingCode(code: string): string | null {
  const country = phoneCountry(code);
  return country && `+${getCountryCallingCode(country)}`;
}

/** Rows whose numbers have been read (withNumbersRead()). */
export type NumbersRead<T extends { phone: string | null }> = Omit<T, "phone"> & { phone: PhoneNumber | null };

/**
 * Rows with each number in international format, as they're kept, read by
 * `country`'s rules, and none where it can't be read as one
 * (phoneNumber()); and the rows whose numbers couldn't be, as they came,
 * for an import to report, as the number is the source's to fix.
 */
export function withNumbersRead<T extends { phone: string | null }>(
  rows: T[],
  country: Country,
): { rows: NumbersRead<T>[]; unread: T[] } {
  const unread: T[] = [];
  const read = rows.map((row) => {
    const phone = row.phone === null ? null : phoneNumber(row.phone, country);
    if (row.phone !== null && !phone) unread.push(row);
    return { ...row, phone };
  });
  return { rows: read, unread };
}

/**
 * A number as people in `country` write it: one of its own without its
 * country code, in its groups, "07700 900000" or, in London,
 * "020 7946 0000" in the UK, and "(415) 555-0100" in the US; another
 * country's as it is. Takes a number as stored ("+447700900000") or as
 * typed ("07700 900 000", "+44 (0)7700 900000"), and gives one it can't
 * read, or knows no groups for, as it came.
 */
export function phoneWords(number: string, country: Country): string {
  const parsed = read(number, country);
  if (!parsed || parsed.countryCallingCode !== getCountryCallingCode(country) || !hasGroups(parsed)) return number;
  return parsed.formatNational();
}
