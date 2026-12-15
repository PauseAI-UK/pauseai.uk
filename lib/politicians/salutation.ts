// A politician's salutation, the words after "Dear", made by rule from what
// their body lists: their title and surname, as each body writes them. It's
// null where the rule can't tell, as for someone whose gender isn't known
// and who has no title: their salutation is then their name, for staff to
// check (lib/politicians/import-changes.ts). Gender is only ever read to choose Mr
// or Ms here, never kept.

import { oneOf, OWN_RANKS, PEER_RANKS, personalTitle } from "@/lib/politician-names";

/** A gender as a source gives it: male, female, another, or not known. */
export type Gender = "male" | "female" | "other" | undefined;

/**
 * Where a body's list has the title a member is addressed by, which is how
 * one is read from it (READ_TITLE). A body says which of its own list
 * (`salutations` in ./body-definition.ts).
 */
export type TitlePlace = "in-name" | "own-field";

/**
 * A title read from a body's list: `known` if it's one a salutation uses,
 * written as a salutation writes it (personalTitle in
 * lib/politician-names.ts); otherwise as the list gives it.
 */
export type ListedTitle = { title: string; known: boolean };

/** The title `listed` is, if it's one a salutation uses. */
function knownTitle(listed: string): ListedTitle | null {
  const title = personalTitle(listed);
  return title ? { title, known: true } : null;
}

/** Whatever `listed` says, as a title: trimmed, with no dot after it. Null if it says nothing. */
function keptTitle(listed: string): ListedTitle | null {
  const title = listed.trim().replace(/\.$/, "").trim();
  return title ? { title, known: false } : null;
}

/** How a title is read from what a body's list has where one goes, by where that is. Null for none there. */
export const READ_TITLE: Record<TitlePlace, (listed: string) => ListedTitle | null> = {
  // At the start of their given names, where only a title a salutation uses can be told from a name.
  "in-name": knownTitle,
  // In a field of its own, so whatever it says is their title: one a salutation uses as a salutation writes it,
  // and any other ("Rev", "Lord") kept as it's listed, for staff to check, as their gender would address them wrongly.
  "own-field": (listed) => knownTitle(listed) ?? keptTitle(listed),
};

/** The title at the start of `words`, as one in a name is read, and the words after it. */
function titled(words: string): { title?: string; rest: string } {
  const [first, ...rest] = words.trim().split(/\s+/);
  const title = READ_TITLE["in-name"](first)?.title;
  return title ? { title, rest: rest.join(" ") } : { rest: words.trim() };
}

/**
 * Title and surname: Sir and Dame take the first name ("Sir Mark"); with
 * no title, Mr or Ms by gender, Mx for another, and null if it isn't known.
 */
export function personalSalutation(
  { title, first, surname }: { title?: string; first: string; surname: string },
  gender: Gender,
): string | null {
  if (title === "Sir" || title === "Dame") return `${title} ${first}`;
  if (title) return `${title} ${surname}`;
  const by = { male: "Mr", female: "Ms", other: "Mx" } as const;
  return gender ? `${by[gender]} ${surname}` : null;
}

/** The parts of Parliament's list name for an MP ("Abbott, Ms Diane"): the surname, then any title and the first name. */
function listName(listAs: string): { title?: string; first: string; surname: string } {
  const [surname, given = ""] = listAs.split(/,\s*/);
  const { title, rest } = titled(given);
  return { title, first: rest.split(/\s+/)[0], surname: surname.trim() };
}

/** An MP's, from Parliament's list name and their gender. */
export function mpSalutation(listAs: string, gender: Gender): string | null {
  return personalSalutation(listName(listAs), gender);
}

/** Whether Parliament's list name for an MP has a title: one they have on record, so the salutation it makes is how they asked to be addressed. */
export function mpTitled(listAs: string): boolean {
  return listName(listAs).title !== undefined;
}

/** A peer's rank at the start of their name, of `ranks`, with "The" before it and "of" after it, if they're there. */
const ranked = (ranks: readonly string[]) => new RegExp(`^(?:The\\s+)?(?:${oneOf(ranks)})\\s+(?:of\\s+)?`, "i");

/** The ranks a peer is written to as Lord, and as Lady (PEER_RANKS in lib/politician-names.ts). */
const LORDS = ranked(PEER_RANKS.Lord);
const LADIES = ranked(PEER_RANKS.Lady);

type OwnRank = (typeof OWN_RANKS)[number];

/**
 * How a peer of each rank that has a way of its own is written to, given
 * their name without "The", and whether "Lord" can come before the rank
 * ("The Lord Bishop of Chelmsford").
 */
const OWN_WAYS: Record<OwnRank, { afterLord: boolean; as: (name: string) => string }> = {
  Archbishop: { afterLord: true, as: () => "Archbishop" },
  Bishop: { afterLord: true, as: () => "Lord Bishop" },
  Duke: { afterLord: false, as: (name) => name },
};

/** Whether a name starts with `rank`, after "The" and, where the rank has it, "Lord", if they're there. */
const holds = (name: string, rank: OwnRank) =>
  new RegExp(`^(?:The\\s+)?${OWN_WAYS[rank].afterLord ? "(?:Lord\\s+)?" : ""}${rank}\\b`, "i").test(name);

/**
 * A peer's, from the name Parliament displays: their rank as Lord or Lady
 * and their title's name without its place ("Baroness Smith of Basildon" is
 * Lady Smith; "The Earl of Kinnoull" is Lord Kinnoull); as Parliament's
 * guide to addressing its members has them, an archbishop is Archbishop, a
 * bishop Lord Bishop, and a duke Duke of his title ("Duke of Wellington").
 */
export function peerSalutation(displayAs: string): string | null {
  const name = displayAs.trim();
  const own = OWN_RANKS.find((rank) => holds(name, rank));
  if (own) return OWN_WAYS[own].as(name.replace(/^The\s+/i, ""));
  const rank = LADIES.test(name) ? "Lady" : LORDS.test(name) ? "Lord" : undefined;
  if (!rank) return null;
  return `${rank} ${name.replace(rank === "Lady" ? LADIES : LORDS, "").replace(/\s+of\s+.*$/i, "")}`;
}

/** Words that join a surname to the word before it: "ap Iorwerth", "Mac Ionmhain", "van der Berg". */
const PARTICLES = new Set([
  "ap",
  "ab",
  "verch",
  "ferch",
  "de",
  "da",
  "di",
  "du",
  "del",
  "der",
  "van",
  "von",
  "le",
  "la",
  "mac",
  "ó",
  "ní",
  "nic",
  "bin",
  "al",
]);

/**
 * The surname in a name written in full ("Steve Bayliss", "Rhun ap
 * Iorwerth"): the last word, with any particles before it. A
 * double-barrelled surname written without its hyphen can't be told from
 * a middle name, so the caller passes `surname` when the source has one.
 */
export function surnameOf(name: string): string {
  const words = name.trim().split(/\s+/);
  let start = words.length - 1;
  while (start > 1 && PARTICLES.has(words[start - 1].toLowerCase())) start--;
  return words.slice(start).join(" ");
}
