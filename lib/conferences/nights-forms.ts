import { PAUSECON_SLUG } from "./pausecon-london-2027";

// The conferences whose own code has a nights form, which the email
// approving someone's accommodation links to. A conference's nights form is
// its own, with its organisers' words, as its sign-up form is; one without
// can't approve accommodation, as the email's link would lead nowhere.

/** The conferences with a nights form, by their identifiers. */
const NIGHTS_FORMS: readonly string[] = [PAUSECON_SLUG];

/** Whether conference `slug`'s code has a nights form. */
export function hasNightsForm(slug: string): boolean {
  return NIGHTS_FORMS.includes(slug);
}
