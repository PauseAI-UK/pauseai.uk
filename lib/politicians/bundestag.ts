// The Bundestag's members, from abgeordnetenwatch.de's API
// (https://www.abgeordnetenwatch.de/api, no key needed), whose data is free
// to use without conditions (CC0 1.0). The Bundestag publishes a list of
// its own, but its terms allow only private use of it without its written
// consent (https://www.bundestag.de/impressum, "Nutzungsbedingungen").
//
// Two answers make a member: their mandate, which says the Wahlkreis they
// stood in, the Land whose list they were on and how they won their seat;
// and the politician it's held by, which has their name in parts, their
// title and their gender. abgeordnetenwatch.de gives no email address, so
// it's made from their name (bundestagAddress()).
//
// A Wahlkreis is a constituency (./wahlkreise.json, by number, which
// scripts/german-postcodes.mjs makes). It elects at most one member, and
// some elect none. The other members come from their party's list for a
// Land. Most of those stood in a Wahlkreis too, and lost, so a Wahlkreis
// can have several members who stood there.

import wahlkreise from "./wahlkreise.json";

/** A Wahlkreis's name, and the two letters of the Land it's in: "Köln I", "NW". */
type Wahlkreis = { name: string; land: string };

const WAHLKREISE: Readonly<Record<string, Wahlkreis>> = wahlkreise;

/** Each Land's two letters, by its name as abgeordnetenwatch.de writes it in a list's: "Landesliste Bayern (…)". */
const LANDS: Readonly<Record<string, string>> = {
  "Baden-Württemberg": "BW",
  Bayern: "BY",
  Berlin: "BE",
  Brandenburg: "BB",
  Bremen: "HB",
  Hamburg: "HH",
  Hessen: "HE",
  "Mecklenburg-Vorpommern": "MV",
  Niedersachsen: "NI",
  "Nordrhein-Westfalen": "NW",
  "Rheinland-Pfalz": "RP",
  Saarland: "SL",
  Sachsen: "SN",
  "Sachsen-Anhalt": "ST",
  "Schleswig-Holstein": "SH",
  Thüringen: "TH",
};

/** How a member won their seat, as abgeordnetenwatch.de says it: in their Wahlkreis, from a list, or from one when someone left. */
type Won = "constituency" | "list" | "moved_up";

/** Something abgeordnetenwatch.de names: "92 - Köln I (Bundestag 2025 - 2029)". */
type Labelled = { label: string };

/** One of `candidacies-mandates`, as far as it's read. */
export type Mandate = {
  politician: { id: number };
  /** The day they took or take their seat, or null where it isn't given. */
  start_date: string | null;
  /** The day they leave or left, "2026-07-19", or null where none is known. */
  end_date: string | null;
  electoral_data: { constituency: Labelled | null; electoral_list: Labelled | null; mandate_won: Won };
};

/** One of `politicians`, as far as it's read. */
export type MandateHolder = {
  id: number;
  label: string;
  first_name: string;
  last_name: string;
  sex: "m" | "f" | "d" | null;
  field_title: string | null;
  party: Labelled | null;
};

/** A sitting member of the Bundestag. */
export type BundestagMember = {
  /** The ID abgeordnetenwatch.de gives them, the same from one term to the next. */
  officialId: number;
  name: string;
  surname: string;
  /** How they're addressed, by their title and gender, "Frau Dr. Example", or by their title alone where their gender doesn't say, or null with neither. */
  salutation: string | null;
  /** Their address by the Bundestag's pattern (bundestagAddress()), which nothing has confirmed. */
  email: string;
  party: string;
  /** The number of the Wahlkreis they stood in, or null for one who was only on a list. */
  wahlkreis: number | null;
  /** The two letters of their Land, or null for one whose list abgeordnetenwatch.de doesn't give, and who stood in no Wahlkreis. */
  land: string | null;
  /** Whether their Wahlkreis elected them, rather than a list. */
  direct: boolean;
};

/** How an address spells each letter that isn't one of a to z once its accents are taken off, and German's own three with theirs. */
const SPELLINGS: Readonly<Record<string, string>> = {
  ä: "ae",
  ö: "oe",
  ü: "ue",
  ß: "ss",
  ı: "i",
  æ: "ae",
  ø: "oe",
  œ: "oe",
  ł: "l",
  đ: "d",
};

/** Words before a surname, which an address leaves out and a list sorts without: Konstantin von Notz is konstantin.notz@, under N. */
const PARTICLES = new Set(["de", "der", "dos", "und", "van", "vom", "von", "zu", "zum", "zur"]);

/** A surname without the particles before it. */
const withoutParticles = (surname: string) =>
  surname
    .split(/\s+/)
    .filter((word) => !PARTICLES.has(word.toLowerCase()))
    .join(" ");

/** A name as an address has it: lower case, without accents or marks, keeping its hyphens. */
const plain = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^a-z]/g, (letter) => SPELLINGS[letter] ?? letter)
    .normalize("NFKD")
    .replace(/[\p{M}.,'’„“”"]/gu, "")
    .trim();

/**
 * A member's address at the Bundestag, by the pattern most have: their
 * first given name, then their surname without its particles, its words run
 * together. A few members' addresses are spelt another way, and the
 * Bundestag publishes no list of them, so one made here is a guess until
 * someone has checked it. Throws for a name it can't spell, rather than
 * make an address that's surely wrong.
 */
export function bundestagAddress({ first_name, last_name }: Pick<MandateHolder, "first_name" | "last_name">): string {
  const [first] = plain(first_name).split(/\s+/);
  const surname = plain(withoutParticles(last_name)).replace(/\s+/g, "");
  if (![first, surname].every((part) => /^[a-z-]+$/.test(part))) {
    throw new Error(`No address can be made for "${first_name} ${last_name}"`);
  }
  return `${first}.${surname}@bundestag.de`;
}

const HONORIFICS = { m: "Herr", f: "Frau", d: null } as const;

/** The Wahlkreis with this number, which throws for none, as after an election that changed them. */
function wahlkreisNumbered(number: number): Wahlkreis {
  if (!Object.hasOwn(WAHLKREISE, number)) throw new Error(`${number} is no Wahlkreis we know: have they changed?`);
  return WAHLKREISE[number];
}

/** The Wahlkreis a mandate says, by its number at the start of its label. */
function wahlkreisOf(constituency: Labelled | null): number | null {
  if (!constituency) return null;
  const number = /^(\d+) - /.exec(constituency.label)?.[1];
  if (number === undefined) throw new Error(`"${constituency.label}" has no Wahlkreis's number`);
  return Number(number);
}

/** The Land of a list, by the name in its label. */
function landOf(list: Labelled | null): string | null {
  const name = /^Landesliste (.+?) \(/.exec(list?.label ?? "")?.[1];
  return (name !== undefined && LANDS[name]) || null;
}

/** The members sitting on the day it is in Germany at `now`, from what abgeordnetenwatch.de answers for their mandates and for the politicians who hold them. */
export function bundestagMembers(
  mandates: readonly Mandate[],
  politicians: readonly MandateHolder[],
  now: Date,
): BundestagMember[] {
  // Written as the mandates' days are, 2026-12-28, which is how Sweden writes one.
  const today = now.toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  const holders = new Map(politicians.map((politician) => [politician.id, politician]));
  return mandates
    .filter(({ start_date, end_date }) => (start_date ?? today) <= today && (end_date ?? today) >= today)
    .map(({ politician: { id }, electoral_data: seat }) => {
      const holder = holders.get(id);
      if (!holder) throw new Error(`abgeordnetenwatch.de gave a mandate of politician ${id}, but not the politician`);
      const honorific = holder.sex && HONORIFICS[holder.sex];
      const wahlkreis = wahlkreisOf(seat.constituency);
      return {
        officialId: id,
        name: holder.label,
        surname: holder.last_name,
        salutation:
          honorific || holder.field_title
            ? [honorific, holder.field_title, holder.last_name].filter(Boolean).join(" ")
            : null,
        email: bundestagAddress(holder),
        // A party's label can have a soft hyphen, to break a long name: "BÜNDNIS 90/\u00ADDIE GRÜNEN".
        party: (holder.party?.label ?? "").replaceAll("\u00AD", ""),
        wahlkreis,
        land: wahlkreis === null ? landOf(seat.electoral_list) : wahlkreisNumbered(wahlkreis).land,
        direct: seat.mandate_won === "constituency",
      };
    });
}

/** Someone's choice of members in one Wahlkreis their postcode reaches into. */
export type WahlkreisMembers = {
  name: string;
  /** By surname, after the member it elected, if any. */
  members: BundestagMember[];
  /**
   * Whether it has no member to offer who stood in it, so `members` are its
   * Land's instead: all to offer but any whose Land isn't known (`land`),
   * which staff have to set.
   */
  wholeLand: boolean;
  /** Whether a member who'd be here is left out for their party, so the page has to say that not every member is listed. */
  someLeftOut: boolean;
};

const german = new Intl.Collator("de");
const bySurname = (a: BundestagMember, b: BundestagMember) =>
  german.compare(withoutParticles(a.surname), withoutParticles(b.surname));

/**
 * The members to offer someone for each of `numbers`, the Wahlkreise their
 * postcode reaches into. Members of a party in `leftOut`, as `party` names
 * it, aren't offered, which is each organisation's to choose. Throws for a
 * party no member is in: its name may have changed, and its members would
 * then be offered with nothing to say so.
 */
export function membersForWahlkreise(
  numbers: readonly number[],
  members: readonly BundestagMember[],
  leftOut: readonly string[],
): WahlkreisMembers[] {
  const unknown = leftOut.filter((party) => !members.some((member) => member.party === party));
  if (unknown.length > 0) throw new Error(`No member is in ${unknown.join(", ")}, to leave out: has its name changed?`);
  const offered = (member: BundestagMember) => !leftOut.includes(member.party);
  const sorted = [...members].sort(bySurname);
  return numbers.map((number) => {
    const { name, land } = wahlkreisNumbered(number);
    const here = sorted.filter((member) => member.wahlkreis === number);
    const stood = [...here.filter((member) => member.direct), ...here.filter((member) => !member.direct)];
    const wholeLand = !stood.some(offered);
    const all = wholeLand ? sorted.filter((member) => member.land === land) : stood;
    return { name, members: all.filter(offered), wholeLand, someLeftOut: !all.every(offered) };
  });
}
