import type { House } from "./filters";
import { politiciansCopy } from "./copy";

// A politician's merge fields, as the letters about them have them: a
// mailing to politicians, a campaign's letter to an MP, and a broadcast,
// which can name its reader's MP. Each letter offers some of them, by its
// own names for them (docs/concepts/letters.md, "A field's name says whose
// it is"), and they're labelled and filled in here for all three.

/** A politician's merge fields, in the order a letter's editor offers them. */
export const POLITICIAN_FIELDS = ["salutation", "name", "constituency", "party", "house"] as const;

export type PoliticianField = (typeof POLITICIAN_FIELDS)[number];

/** A politician, as far as their fields are filled in from. */
export type FieldPolitician = {
  salutation: string;
  name: string;
  constituency: string | null;
  party: string;
  house: House;
};

/**
 * The fields about a politician a letter offers, in order. In a letter to
 * them each is named as it is here; in one to someone else, `whose` goes in
 * front, as `mpName`. Where the letter names someone else too, `othersNamed`,
 * the politician's name says whose it is: "MP's name".
 */
export type PoliticianFields<F extends PoliticianField = PoliticianField> = {
  fields: readonly F[];
  whose?: string;
  othersNamed?: boolean;
};

/** Each field's value for a politician: blank for a constituency they have none of, and their house in words. */
const VALUES: Record<PoliticianField, (politician: FieldPolitician) => string> = {
  salutation: (politician) => politician.salutation,
  name: (politician) => politician.name,
  constituency: (politician) => politician.constituency ?? "",
  party: (politician) => politician.party,
  house: (politician) => politiciansCopy.houses[politician.house],
};

/** A field's name in a letter offering `offered`: its own, or with whose it is in front, as `mpName`. */
export function fieldName(offered: PoliticianFields, field: PoliticianField): string {
  return offered.whose ? `${offered.whose}${field.charAt(0).toUpperCase()}${field.slice(1)}` : field;
}

/** The fields a letter offers, by their names in it, each with its label, as the editor's chips say them. */
export function politicianFields(offered: PoliticianFields): { id: string; label: string }[] {
  return offered.fields.map((field) => ({
    id: fieldName(offered, field),
    label: field === "name" && offered.othersNamed ? politiciansCopy.mpNameField : politiciansCopy.fields[field],
  }));
}

/** Each field a letter offers' label, by its name in the letter. */
export function politicianLabels(offered: PoliticianFields): Record<string, string> {
  return Object.fromEntries(politicianFields(offered).map(({ id, label }) => [id, label]));
}

/** A politician's value for each field a letter offers, by its name in the letter. */
export function politicianValues<F extends PoliticianField>(
  offered: PoliticianFields<F>,
  politician: Pick<FieldPolitician, F>,
): Record<string, string> {
  // Only the fields offered are read, so a politician with those alone is enough.
  const whole = politician as FieldPolitician;
  return Object.fromEntries(offered.fields.map((field) => [fieldName(offered, field), VALUES[field](whole)]));
}
