// The words of a march's sign-up form, as PauseAI UK's marches' sign-ups have
// them, in a file of their own, which names no march. The March to Freeze AI's
// form (app/(sites)/_components/FreezeSignupForm.tsx) has these for PauseAI UK's
// sign-ups, and lib/content/freeze-signups.ts the rest.
import type { MarchFieldsWrong, MarchFormAsks } from "@/lib/march-registration";
import { PAUSEAI_UK_ORGANISATION, type Organisation } from "@/lib/organisations";

/** What PauseAI UK's marches' form asks: a postcode, which it needn't have, and one tick for updates by email and text. */
export const marchFormAsks: MarchFormAsks = { postcode: "optional", consent: "updates" };

/** What's wrong with each field the form checks, in words, by what's wrong with it. */
type MarchFormWrong = { [Field in keyof MarchFieldsWrong]: Record<MarchFieldsWrong[Field], string> };

/** What the server says about a name, email or phone number it won't take. */
export const marchFormErrors = {
  missing: (label: string) => `Please enter your ${label}.`,
  check: (label: string) => `Please check your ${label}.`,
  emailMissing: "Please enter your email address.",
  emailInvalid: "Please enter a valid email address.",
  // A number it can't read: one from 0 for the UK, or + and its country code for anywhere else.
  phoneInvalid: "Please check your phone number. Start with 0 for a UK number, or + and the country code.",
};

/** Who keeps a sign-up that's `organisation`'s, before the link to its privacy policy. */
export const keptBy = (organisation: Organisation) => `${organisation.name} keeps your details. See its`;

/** The form's labels, hints and messages on PauseAI UK's sign-ups. Another organisation's has its own, in the same shape. */
export const marchFormCopy = {
  name: "Full name",
  email: "Email address",
  phone: "Phone",
  postcode: "Postcode",
  optional: "Optional",
  phoneHint: "For text updates about events",
  postcodeHint: "For local and constituency campaigns",
  consent: "Keep me in the loop about future campaigns by email and text. (You can unsubscribe at any time.)",
  honeypot: "Leave this empty",
  submit: "Register",
  submitting: "Registering…",
  failed: "Sorry, your registration didn't go through.",
  lumaFallback: "Register on our Luma event page instead.",
  privacy: keptBy(PAUSEAI_UK_ORGANISATION),
  privacyLink: "privacy policy",
  /** What the form says is wrong with each field the server won't take. */
  wrong: {
    name: { missing: marchFormErrors.missing("full name"), check: marchFormErrors.check("full name") },
    email: { missing: marchFormErrors.emailMissing, invalid: marchFormErrors.emailInvalid },
    phone: { invalid: marchFormErrors.phoneInvalid },
    // Its postcode is optional, and any is taken, so nothing is ever wrong with one.
    postcode: { missing: "", invalid: "", unknown: "" },
    // It asks no city.
    city: { missing: "", unknown: "" },
  } satisfies MarchFormWrong,
};

/** The words of a sign-up's form: PauseAI UK's, or another organisation's in the same shape. */
export type MarchFormCopy = typeof marchFormCopy;
