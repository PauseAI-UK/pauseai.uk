// A link that opens a campaign's form filled in, with every field the
// writer fills in (FORM_FIELDS), after the page's #, which browsers never
// send on, so they stay out of logs. A broadcast's link to write to their MP
// leads to one (lib/broadcasts/write-links.server.ts), and so does PauseCon's
// page after signing up for its lobby. The form reads it, then takes it off
// the page's address (EmailYourMpTool), and hands the email on to the letter.

/** Every field of the form and its letter that the writer fills in, as named after the #. */
export const FORM_FIELDS = ["name", "address", "postcode", "email"] as const;

/**
 * What a campaign's form is opened with: each field as it'll be shown,
 * empty when not known. Every field is given, so whatever opens the form
 * says what it knows of each.
 */
export type FormFill = Record<(typeof FORM_FIELDS)[number], string>;

/** The address of the campaign's page at `path`, with `fill` after its #, leaving out what's empty. */
export function filledFormPath(path: string, fill: FormFill): string {
  const after = new URLSearchParams(FORM_FIELDS.filter((field) => fill[field]).map((field) => [field, fill[field]]));
  return after.size ? `${path}#${after}` : path;
}

/** What `hash`, a page's address after and including its #, opens the form with; undefined for none of it. */
export function formFillIn(hash: string): FormFill | undefined {
  const given = new URLSearchParams(hash.slice(1));
  const fill = Object.fromEntries(FORM_FIELDS.map((field) => [field, given.get(field) ?? ""])) as FormFill;
  return FORM_FIELDS.some((field) => fill[field]) ? fill : undefined;
}
