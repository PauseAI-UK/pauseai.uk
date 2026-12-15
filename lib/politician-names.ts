import { HOUSES, houseDefinition } from "./politician-houses";

// The words written around a politician's name that aren't the name: the
// titles before it, a peer's rank, and the letters after it. Each is listed
// once here, and whatever reads a name takes the ones it needs: a
// salutation (lib/politicians/salutation.ts), matching a name in a body's
// list (lib/politicians/domains.ts), a line staff paste
// (lib/politicians/records.server.ts), and the forms of address a name
// makes and the Lord a subject names (lib/letters/one-off.ts). Below every
// feature, as letters reads names and may not use politicians.

/** The titles a person is addressed by, as a salutation writes each. */
export const PERSONAL_TITLES = ["Mr", "Mrs", "Ms", "Miss", "Mx", "Dr", "Sir", "Dame", "Professor"] as const;
export type PersonalTitle = (typeof PERSONAL_TITLES)[number];

/** A title as it's written short, by the title it's short for. */
const SHORT_TITLES: Readonly<Record<string, PersonalTitle>> = { Prof: "Professor" };

/** Each way a personal title is written: in full, or short. */
export const TITLE_WORDS: readonly string[] = [...PERSONAL_TITLES, ...Object.keys(SHORT_TITLES)];

/** The title each way of writing one is, by the way in lower case. */
const TITLES_BY_WORD = new Map<string, PersonalTitle>([
  ...PERSONAL_TITLES.map((title) => [title.toLowerCase(), title] as const),
  ...Object.entries(SHORT_TITLES).map(([short, title]) => [short.toLowerCase(), title] as const),
]);

/**
 * The title a word is, as a salutation writes it, whatever its case, with
 * or without a dot after it, in full or short: "mr.", "Prof". Undefined for
 * any other word.
 */
export function personalTitle(word: string): PersonalTitle | undefined {
  return TITLES_BY_WORD.get(word.trim().replace(/\.$/, "").toLowerCase());
}

/** The words before a name that say how someone is styled, which no one is addressed by: "The Rt Hon". */
export const STYLE_WORDS = ["The", "Rt", "Right", "Hon", "Honourable"] as const;

/** The ranks a peer's name starts with, by how a peer of that rank is written to: as Lord, or as Lady. */
export const PEER_RANKS = {
  Lord: ["Lord", "Viscount", "Earl", "Marquess", "Baron"],
  Lady: ["Baroness", "Lady", "Viscountess", "Countess", "Marchioness"],
} as const;

/** The ranks written to in a way of their own (peerSalutation in lib/politicians/salutation.ts). */
export const OWN_RANKS = ["Duke", "Bishop", "Archbishop"] as const;

/** Every rank a peer's name starts with. */
export const RANK_WORDS: readonly string[] = [...PEER_RANKS.Lord, ...PEER_RANKS.Lady, ...OWN_RANKS];

/** The letters after a member's name, every house's (lib/politician-houses.ts). */
export const MEMBER_LETTERS: readonly string[] = HOUSES.flatMap((house) => houseDefinition(house).letters);

/** The honours and offices written after a name, which no house gives. */
export const HONOUR_LETTERS = ["KC", "QC", "KBE", "GBE", "DBE", "CBE", "OBE", "MBE", "PC", "FRS"] as const;

/**
 * A pattern's alternatives, one for each of `words`, the longest first, so
 * that a word another starts with ("MS", "MSP") doesn't hide it.
 */
export function oneOf(words: readonly string[]): string {
  return [...words]
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
}

/** A name without the letters after it, of those in `letters`: "Steve Bayliss MS" is Steve Bayliss. */
export function withoutLetters(name: string, letters: readonly string[]): string {
  return name.trim().replace(new RegExp(`(?:\\s+(?:${oneOf(letters)}))+$`), "");
}
