// The words of the March to Freeze AI's form
// (app/(sites)/_components/FreezeSignupForm.tsx), on every site that has it:
// each sign-up's (FREEZE_SIGNUPS), its country and city fields', and which
// privacy policy a sign-up is under.
import type { FreezeSignupId } from "@/lib/events/freeze-signups";
import { MARCH_CITIES, marchIn, type MarchCity, type PageCity } from "@/lib/events/march-places";
import { asksPostcode } from "@/lib/march-registration";
import { MARCHES, marchSaid, type MarchSaid } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, pageElsewhere, type Country, type Organisation } from "@/lib/organisations";
import { keptBy, marchFormCopy, marchFormErrors, type MarchFormCopy } from "./march-form";

/** What the form's words say of each city's march, as it stands (freezeMarchesNow()). */
export type FreezeMarches = Record<MarchCity, MarchSaid>;

/** Each city's march as it's written (MARCHES), which is when it is unless its Luma event says otherwise. */
export const freezeMarchesWritten = Object.fromEntries(
  MARCH_CITIES.map(({ id, march }) => [id, marchSaid(MARCHES[march])]),
) as FreezeMarches;

/**
 * The privacy policy a sign-up `keeper` keeps is under, as the form links to
 * it on the page of the march in `own`: a page of the same site, or at the
 * keeper's own address.
 */
export const privacyPolicyOf = (keeper: Organisation, own: PageCity) =>
  pageElsewhere(marchIn(own).organisation, keeper, "/privacy") ?? "/privacy";

/**
 * March to Freeze AI's sign-ups' words, with a ZIP code, and nothing under the
 * phone number but its tick box, which says what the number is for. Its
 * words for a ZIP code it won't take are for the sign-up that has to have
 * one, for no march (FREEZE_SIGNUPS), and its words for a city it won't
 * take for the one that asks a city. It has no Luma event to offer when
 * registering fails. Its privacy line says March to Freeze AI keeps the
 * sign-up, before the link to its privacy policy.
 */
export const freezeFormCopy: MarchFormCopy = {
  name: "Full name",
  email: "Email address",
  phone: "Phone",
  postcode: "ZIP code",
  optional: "Optional",
  phoneHint: "",
  postcodeHint: "For district-based campaigns",
  // What US carriers' guidance asks a box that agrees to texts to say: who the texts are from, that message and
  // data rates may apply, and that replying STOP ends them. How often they come, and HELP, are for the first text.
  consent: "Text me updates from March to Freeze AI. Message and data rates may apply. Reply STOP to stop.",
  honeypot: "Leave this empty",
  submit: "Register",
  submitting: "Registering…",
  failed: marchFormCopy.failed,
  lumaFallback: "",
  privacy: keptBy(ALLIANCE_ORGANISATION),
  privacyLink: marchFormCopy.privacyLink,
  wrong: {
    name: marchFormCopy.wrong.name,
    email: marchFormCopy.wrong.email,
    // A number it can't read: ten digits for the US, or + and its country code for anywhere else.
    phone: {
      invalid:
        "Please check your phone number. Give all ten digits for a US number, or start with + and the country code.",
    },
    postcode: {
      missing: "Please enter your ZIP code.",
      invalid: "Please enter a five-digit ZIP code.",
      unknown: "Please enter a valid ZIP code.",
    },
    city: {
      missing: "Please pick your city from the list.",
      unknown: "Please pick your city from the list again.",
    },
  },
};

/** What takes the form's place once someone has registered for `march`: that they have, and that they'll hear from us at `email`. */
const registeredFor = (march: MarchSaid) => ({
  title: "You’re registered. Thank you!",
  detail: (email: string) =>
    `We’ll send updates about the march to ${email}. See you on ${march.dateLong} in ${march.city}!`,
});

/**
 * Which march a lozenge's sign-up is for, and when and where it is, under
 * the lozenges: its times with their zone, as the form is for marches in
 * more than one.
 */
const aboutMarch = (march: MarchSaid) =>
  `${march.name}, ${march.city}. ${march.dateLong}, ${march.time} ${march.zone}.`;

/** The words of the form's country field, under its choice of where to march. */
export const freezeChoiceCopy = {
  country: "Country",
  countryHint: "Type to search, or pick from the list.",
  noCountry: "No country found.",
};

/**
 * The words of the form's city field (FreezeCityField), on a sign-up that
 * asks a city: its label and hint, what its box says before anything is
 * typed and what its list says when no city of the country matches, each
 * with the country's name, what it says when the cities couldn't be asked
 * for, and the button that picks another.
 */
export const freezeCityCopy = {
  label: "Your city",
  hint: "Start typing, then pick it from the list.",
  placeholder: (country: string) => `A city in ${country}`,
  none: (country: string) => `No city found in ${country}. Try a larger nearby one.`,
  failed: "We couldn’t look up cities just now. Please try again.",
  change: "Change",
};

/**
 * What a sign-up for no march says: its title, what it calls the name, as
 * the country is asked above it, and what's wrong with one it won't take,
 * and what it says in place of a march's Register, and once it's sent.
 */
const noMarch = {
  title:
    "There’s no march near you yet! Tell us your email, and we’ll let you know when there is one, or related news.",
  name: "Your name",
  wrongName: { missing: marchFormErrors.missing("name"), check: marchFormErrors.check("name") },
  submit: "Sign up",
  submitting: "Signing up…",
  done: {
    title: "Thank you. You’re on the list.",
    detail: (email: string) => `We’ll email ${email} when a march is set up near you, or related news.`,
  },
};

/** A sign-up's words on the form. */
export type FreezeSignupWords = {
  /** Its march, and when and where it is, in small under the lozenges; null for a sign-up for no march. */
  about: string | null;
  /** What it's for, as the title of what it asks, under the lozenges; null for a march's, which its line says. */
  title: string | null;
  /** The form's labels, hints and messages. Its `privacy` says who keeps the sign-up, before the link. */
  form: MarchFormCopy;
  /** What takes the form's place once it's sent, with the email they gave. */
  done: { title: string; detail: (email: string) => string };
};

/** The words of a march's sign-up, by the country whose organisation it is. */
const MARCH_FORM_COPY: Record<Country, MarchFormCopy> = { US: freezeFormCopy, GB: marchFormCopy };

/** The line by the button of a sign-up to March to Freeze AI from outside the US and the UK, where signing up is the yes to its emails. */
const YES_TO_EMAILS = "You’ll get emails from March to Freeze AI, and can unsubscribe at any time. See its";

/** The words of the sign-up of the march in `city`: its organisation's, but that one outside its country, which asks no postal code, says signing up is a yes to emails. */
function marchCopyOf(city: MarchCity): MarchFormCopy {
  const { organisation, signup } = marchIn(city);
  const copy = MARCH_FORM_COPY[organisation.country];
  return !asksPostcode(signup.asks) ? { ...copy, privacy: YES_TO_EMAILS } : copy;
}

/**
 * The words of each sign-up the form makes (FREEZE_SIGNUPS). A march's in the
 * US are March to Freeze AI's (freezeFormCopy), and so are one's outside the
 * US and the UK, with its line by the button (marchCopyOf()). In the US one for no march
 * has them too, but that its ZIP code's hint says what it's for there. So has
 * one for no march in any other country, which has no tick: its line by the
 * button says they'll get March to Freeze AI's emails. The UK's are PauseAI
 * UK's marches' (marchFormCopy). Each names the organisation whose sign-up it
 * is, before the link to its privacy policy (privacyPolicyOf()). A march's
 * says when `marches` has it.
 */
export const freezeSignupWordsAt = (marches: FreezeMarches) =>
  ({
    ...(Object.fromEntries(
      MARCH_CITIES.map(({ id }) => [
        id,
        {
          about: aboutMarch(marches[id]),
          title: null,
          form: marchCopyOf(id),
          done: registeredFor(marches[id]),
        },
      ]),
    ) as Record<MarchCity, FreezeSignupWords & { about: string }>),
    "elsewhere-us": {
      about: null,
      title: noMarch.title,
      form: {
        ...freezeFormCopy,
        name: noMarch.name,
        postcodeHint: "So we know when a march is near you",
        submit: noMarch.submit,
        submitting: noMarch.submitting,
        wrong: { ...freezeFormCopy.wrong, name: noMarch.wrongName },
      },
      done: noMarch.done,
    },
    "elsewhere-gb": {
      about: null,
      title: noMarch.title,
      form: {
        ...marchFormCopy,
        name: noMarch.name,
        submit: noMarch.submit,
        submitting: noMarch.submitting,
        // It has to have a postcode, which nothing checks against a list, so one is never unknown.
        wrong: {
          ...marchFormCopy.wrong,
          name: noMarch.wrongName,
          postcode: {
            missing: "Please enter your postcode.",
            invalid: "Please enter a valid UK postcode.",
            unknown: "",
          },
        },
      },
      done: noMarch.done,
    },
    "elsewhere-world": {
      about: null,
      title: noMarch.title,
      form: {
        ...freezeFormCopy,
        name: noMarch.name,
        submit: noMarch.submit,
        privacy: YES_TO_EMAILS,
        submitting: noMarch.submitting,
        wrong: { ...freezeFormCopy.wrong, name: noMarch.wrongName },
      },
      done: noMarch.done,
    },
  }) satisfies Record<FreezeSignupId, FreezeSignupWords>;

/** The words of each sign-up, with its march when it's written to be. */
export const freezeSignupWords = freezeSignupWordsAt(freezeMarchesWritten);

/** What takes the form's place once someone has registered for San Francisco's march, as it's written. */
export const freezeRegisteredCopy = freezeSignupWords["san-francisco"].done;
