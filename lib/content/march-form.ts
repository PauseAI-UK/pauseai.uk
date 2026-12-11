// The march sign-up form's words (app/(sites)/_components/SignupForm.tsx), in a
// file of their own, which names no march: a site of its own that shows the
// form (app/(sites)/(ai-treaty-now)/) loads them without the march's share card's.

/** The form's labels, hints and messages, as PauseAI UK's marches give them to it. A march of another site's gives its own, in the same shape. */
export const marchFormCopy = {
  head: "Count me in",
  /** After the number of people registered, in the form's corner. */
  count: "registered so far",
  name: "Full name",
  email: "Email address",
  phone: "Phone",
  city: "City",
  postcode: "Postcode",
  optional: "Optional",
  phoneHint: "For text updates about events",
  cityHint: "For local group updates",
  postcodeHint: "For constituency-based campaigns",
  consent: "Keep me in the loop about future campaigns by email and text. (You can unsubscribe at any time.)",
  honeypot: "Leave this empty",
  submit: "Register",
  submitting: "Registering…",
  failed: "Sorry, your registration didn't go through.",
  lumaFallback: "Register on our Luma event page instead.",
  privacy: "We only use your data to organise and improve our campaigns. See our",
  privacyLink: "privacy policy",
};

/** What the server says about a name, email or phone number it won't take. */
export const marchFormErrors = {
  missing: (label: string) => `Please enter your ${label}.`,
  check: (label: string) => `Please check your ${label}.`,
  emailMissing: "Please enter your email address.",
  emailInvalid: "Please enter a valid email address.",
  // A number it can't read: one from 0 for the UK, or + and its country code for anywhere else.
  phoneInvalid: "Please check your phone number. Start with 0 for a UK number, or + and the country code.",
};

/** The words of a march's form: this march's, or another site's march's in the same shape. */
export type MarchFormCopy = typeof marchFormCopy;
