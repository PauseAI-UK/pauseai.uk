// The code a conference has, by its slug (CONFERENCE_CODE). A conference is
// a row staff make, and only one whose slug is here has a public page and a
// sign-up form, written for it, as each asks its own questions. What its
// code says of it is all here, every part said (ConferenceCode).
import { PAUSECON_CODE, PAUSECON_SLUG } from "./pausecon-uk-2027";
import type { ConferenceCode } from "./conference-days";

/** Every conference with code of its own, by its slug. */
export const CONFERENCE_CODE = {
  [PAUSECON_SLUG]: PAUSECON_CODE,
} satisfies Record<string, ConferenceCode>;

/** Conference `slug`'s code: null for a conference staff made that has none, so no public page or form. */
export function codeOf(slug: string): ConferenceCode | null {
  return Object.hasOwn(CONFERENCE_CODE, slug) ? CONFERENCE_CODE[slug as keyof typeof CONFERENCE_CODE] : null;
}

/** Whether conference `slug`'s code has a nights form, which the email approving a bed links to. */
export function hasNightsForm(slug: string): boolean {
  return codeOf(slug)?.nightsForm === true;
}
