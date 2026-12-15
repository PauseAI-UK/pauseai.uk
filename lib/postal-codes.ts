// A postal code, whatever its country calls it: a UK postcode, a US ZIP
// code. Each country's is a class of its own, which has to say what can be
// one of its codes, how it's kept and how it's shown, what a spreadsheet
// loses of one, put back before that same check, and how a question asking
// for one is worded. Every code the site keeps, from a form, a file, Luma
// or CiviCRM, is read by its organisation's country's class.
import type { Country } from "./organisations";
import { displayPostcode } from "./postcodes";

abstract class PostalCodes {
  /** A code as typed, trimmed, as the country keeps one, or null if it can't be one of its. */
  abstract kept(typed: string): string | null;

  /** A kept code as the country writes its own. */
  abstract shown(code: string): string;

  /** A spreadsheet's cell as typed, with what a spreadsheet loses put back, ready for kept(). */
  protected abstract repaired(cell: string): string;

  /** What a question asking for one says, such as a Luma event's registration question. */
  abstract readonly question: RegExp;

  /** A code from a spreadsheet's cell, trimmed, as kept() keeps one, once what a spreadsheet loses is put back. */
  fromSpreadsheet(cell: string): string | null {
    return this.kept(this.repaired(cell));
  }
}

/**
 * A UK postcode, in capitals, with its spaces as typed: a full one ("SE15
 * 4QQ") or its first half ("SE15"). Whether there's such a postcode is
 * asked of postcodes.io later.
 */
class UkPostcodes extends PostalCodes {
  kept(typed: string): string | null {
    const code = typed.toUpperCase();
    return /^[A-Z]{1,2}\d[A-Z\d]?(?: ?\d[A-Z]{2})?$/.test(code) ? code : null;
  }

  shown(code: string): string {
    return displayPostcode(code);
  }

  /** A spreadsheet reads a postcode as text, as it has letters, so it loses nothing. */
  protected repaired(cell: string): string {
    return cell;
  }

  readonly question = /postcode/i;
}

/** The lowest ZIP code there is, 00501, in Holtsville, New York. */
const LOWEST_ZIP = 501;

/** A US ZIP code's five digits, without the four more a ZIP+4 has. */
class ZipCodes extends PostalCodes {
  kept(typed: string): string | null {
    return /^(\d{5})(?:[- ]?\d{4})?$/.exec(typed)?.[1] ?? null;
  }

  shown(code: string): string {
    return code;
  }

  readonly question = /\bzip|postal code/i;

  /**
   * A spreadsheet reads a ZIP code as a number, dropping its leading zeros:
   * "02139" becomes "2139". Every ZIP code has five digits, so four, alone or
   * before a ZIP+4's four, can only be one that lost a zero. Three can only
   * be one that lost two, but none is lower than 00501, so a lower three is a
   * mistake, and stays as it is for kept() to refuse.
   */
  protected repaired(cell: string): string {
    const short = /^(\d{3,4})((?:-\d{4})?)$/.exec(cell);
    if (!short) return cell;
    const [, digits, plus4] = short;
    return digits.length === 4 || Number(digits) >= LOWEST_ZIP ? digits.padStart(5, "0") + plus4 : cell;
  }
}

const RULES: Record<Country, PostalCodes> = { GB: new UkPostcodes(), US: new ZipCodes() };

/** A postal code as typed, as one of `country`'s is kept, or null if it can't be one of its. */
export function postalCode(typed: string, country: Country): string | null {
  return RULES[country].kept(typed.trim());
}

/** A postal code from a spreadsheet's cell, as one of `country`'s is kept, with what a spreadsheet loses put back; or null. */
export function postalCodeFromSpreadsheet(cell: string, country: Country): string | null {
  return RULES[country].fromSpreadsheet(cell.trim());
}

/** A postal code as `country` writes its own: "SW1A 1AA", "94103". */
export function postalCodeWords(code: string, country: Country): string {
  return RULES[country].shown(code);
}

/** Whether a question, by its label, asks for one of `country`'s postal codes: "What's your postcode?", "ZIP code". */
export function asksForPostalCode(label: string, country: Country): boolean {
  return RULES[country].question.test(label);
}
