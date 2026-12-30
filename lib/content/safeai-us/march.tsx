// The March to Freeze AI, a site of its own
// (app/(sites)/safeai-us/), on the marches' pages' sections: its facts, and the words
// it says in place of the UK march's.
import type { FreezeLozengeId, FreezeSignupId } from "@/lib/events/freeze-signups";
import { MARCHES, marchSaid, type March, type MarchSaid } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, siteMailbox, type Organisation } from "@/lib/organisations";
import { ALLIANCE_IMAGES, ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { marchFormCopy, marchFormErrors, type MarchFormCopy } from "../march-form";
import { readyPhoto, STAIRCASE_WIDTHS } from "./photos";

/** The March to Freeze AI, at the root of its organisation's site. Its route isn't settled, and its page links to no Luma event. */
export const freezeMarch = MARCHES["freeze-2027-02"];

/** March to Freeze AI's site, whose page the march's is. */
export const freezeSite = { name: "March to Freeze AI", url: ALLIANCE_ORIGIN };

/** Where to follow and write to March to Freeze AI, at the foot of its pages: its accounts, and its staff's and the press's mailboxes. */
export const freezeContacts = {
  x: "https://x.com/marchtofreezeai",
  instagram: "https://www.instagram.com/marchtofreezeai/",
  emails: [siteMailbox(ALLIANCE_ORGANISATION, "hello"), `press@${ALLIANCE_ORGANISATION.email.domain}`],
};

/** What a search engine or a shared link says of the page, with when `march`, its march as it stands, is. */
export const freezeDescription = (march: Pick<March, "dateLong" | "city">) =>
  `Join the biggest ever demonstration for AI safety. ${march.dateLong}, ${march.city}.`;

/** A photo in a panel of the hero, and the part of it the panel shows, as an object-position. */
export type HeroPanel = { src: string; position: string };

/** The hero's photos in quarters: the first two down the left, behind the words, so darkened; the other two down the right. */
export const freezeHeroPhotos: HeroPanel[] = [
  { src: `${ALLIANCE_IMAGES}/hero/hero-march.jpg`, position: "56% 50%" },
  { src: `${ALLIANCE_IMAGES}/hero/ai-treaty-now-banner.jpg`, position: "45% 75%" },
  { src: `${ALLIANCE_IMAGES}/hero/crowd-signs.jpg`, position: "62% 50%" },
  { src: `${ALLIANCE_IMAGES}/hero/stop-the-ai-race-march.avif`, position: "44% 50%" },
];

/** How to help before the day. */
export const freezeInvolved = (
  <p>
    Find canvassing and other volunteering events on our Luma calendar, if you&rsquo;re interested in helping to spread
    the word.
  </p>
);

/** Who keeps a sign-up that's `organisation`'s, before the link to its privacy policy. */
function keptBy(organisation: Organisation): string {
  return `${organisation.name} keeps your details. See its`;
}

/**
 * The form's words, with a ZIP code, and nothing under the
 * phone number but its tick box, which says what the number is for. Its
 * words for a ZIP code it won't take are for the sign-up that has to have
 * one, for no march (FREEZE_SIGNUPS), and its words for a city it won't
 * take for the one that asks a city. It has no Luma event to offer when
 * registering fails. Its privacy line says March to Freeze AI keeps the
 * sign-up, before the link to its privacy policy.
 */
export const freezeFormCopy: MarchFormCopy = {
  head: "Count me in",
  count: "registered so far",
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

/** New York's march, on the same site as San Francisco's. */
const newYorkMarch = MARCHES["freeze-new-york"];

/** London's march, PauseAI UK's next, which the form signs people up for too. */
const londonMarch = MARCHES["uk-2027-04"];

/**
 * The marches the form signs people up for, as its words say each: as they
 * stand, when the page that draws the form asks Luma (freezeMarchesNow(),
 * lib/events/march.server.ts).
 */
export type FreezeMarches = { sanFrancisco: MarchSaid; newYork: MarchSaid; london: MarchSaid };

/** Those marches as they're written (MARCHES), which is when each is unless its Luma event says otherwise. */
export const freezeMarchesWritten: FreezeMarches = {
  sanFrancisco: marchSaid(freezeMarch),
  newYork: marchSaid(newYorkMarch),
  london: marchSaid(londonMarch),
};

/** What takes the form's place once someone has registered for San Francisco's march, as it's written. */
export const freezeRegisteredCopy = registeredFor(freezeMarchesWritten.sanFrancisco);

/**
 * Which march a lozenge's sign-up is for, and when and where it is, under
 * the lozenges: its times with their zone, as the form is for marches in
 * more than one.
 */
const aboutMarch = (march: MarchSaid) =>
  `${march.name}, ${march.city}. ${march.dateLong}, ${march.time} ${march.zone}.`;

/** The words of the form's choice of where to march, above its fields: its question, which is the form's heading, and its country field's. */
export const freezeChoiceCopy = {
  where: "Where will you march?",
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

/** Each lozenge's name: a march's city, or anywhere else. */
export const freezeLozengeNames = {
  "san-francisco": freezeMarch.city,
  "new-york": newYorkMarch.city,
  london: londonMarch.city,
  elsewhere: "My city",
} satisfies Record<FreezeLozengeId, string>;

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

/** PauseAI UK's privacy policy, at its own address. */
const pauseAiUkPrivacy = `${londonMarch.organisation.origin}/privacy`;

/** March to Freeze AI's privacy policy, a page of the form's own site. */
export const freezePrivacyPath = "/privacy";

/** A sign-up's words on the form. */
export type FreezeSignupWords = {
  /** Its march, and when and where it is, in small under the lozenges; null for a sign-up for no march. */
  about: string | null;
  /** What it's for, as the title of what it asks, under the lozenges; null for a march's, which its line says. */
  title: string | null;
  /** The form's labels, hints and messages. Its `privacy` says who keeps the sign-up, before the link. */
  form: MarchFormCopy;
  /** The privacy policy its privacy line links to: that of the organisation that keeps the sign-up. */
  privacyHref: string;
  /** What takes the form's place once it's sent, with the email they gave. */
  done: { title: string; detail: (email: string) => string };
};

/**
 * The words of each sign-up the form makes (FREEZE_SIGNUPS). San
 * Francisco's and New York's are the form's own, and in the US one for no march has them
 * too, but that its ZIP code's hint says what it's for there. So has one
 * for no march in any other country, which has no tick: its line by the
 * button says they'll get March to Freeze AI's emails. London's are PauseAI UK's marches' form's, and so are the UK's for
 * no march. Each names the organisation whose sign-up it is, with its
 * privacy policy. A march's say when `marches` has it.
 */
export const freezeSignupWordsAt = (marches: FreezeMarches) =>
  ({
    "san-francisco": {
      about: aboutMarch(marches.sanFrancisco),
      title: null,
      form: freezeFormCopy,
      privacyHref: freezePrivacyPath,
      done: registeredFor(marches.sanFrancisco),
    },
    "new-york": {
      about: aboutMarch(marches.newYork),
      title: null,
      form: freezeFormCopy,
      privacyHref: freezePrivacyPath,
      done: registeredFor(marches.newYork),
    },
    london: {
      about: aboutMarch(marches.london),
      title: null,
      form: { ...marchFormCopy, privacy: keptBy(londonMarch.organisation) },
      privacyHref: pauseAiUkPrivacy,
      done: registeredFor(marches.london),
    },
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
      privacyHref: freezePrivacyPath,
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
        privacy: keptBy(londonMarch.organisation),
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
      privacyHref: pauseAiUkPrivacy,
      done: noMarch.done,
    },
    "elsewhere-world": {
      about: null,
      title: noMarch.title,
      form: {
        ...freezeFormCopy,
        name: noMarch.name,
        submit: noMarch.submit,
        privacy: "You’ll get emails from March to Freeze AI, and can unsubscribe at any time. See its",
        submitting: noMarch.submitting,
        wrong: { ...freezeFormCopy.wrong, name: noMarch.wrongName },
      },
      privacyHref: freezePrivacyPath,
      done: noMarch.done,
    },
  }) satisfies Record<FreezeSignupId, FreezeSignupWords>;

/** The words of each sign-up, with each march when it's written to be. */
export const freezeSignupWords = freezeSignupWordsAt(freezeMarchesWritten);

/**
 * The photo staircase's four columns, of two photos each, from Ban RSI's and
 * Stop the AI Race's protests, as their ready-made copies.
 */
export const freezeStaircasePhotos = [
  ["ban-rsi-holding-sign.jpg", "stop-the-ai-race-dc.jpg"],
  ["stop-the-ai-race-be-prepared.jpg", "ban-rsi-race-off-a-cliff.jpg"],
  ["ban-rsi-stop-sign.jpg", "stop-the-ai-race-make-a-deal.jpg"],
  ["stop-the-ai-race-megaphone.jpg", "stop-the-ai-race-handshake.jpg"],
].map((column) => column.map((photo) => readyPhoto(`${ALLIANCE_IMAGES}/staircase/${photo}`, STAIRCASE_WIDTHS)));

/**
 * The press under the photo staircase: stories on the protests of the groups
 * marching, each by its outlet's wordmark.
 */
export const freezePress = [
  {
    outlet: "BBC",
    href: "https://youtu.be/-0CRojvk1FE?t=146",
    logo: `${ALLIANCE_IMAGES}/press/bbc.svg`,
    width: 560,
    height: 160,
    h: 22,
    phoneH: 18,
  },
  {
    outlet: "The Guardian",
    href: "https://www.theguardian.com/technology/2026/nov/19/anthropic-ipo-protests",
    logo: `${ALLIANCE_IMAGES}/press/the-guardian.svg`,
    width: 295,
    height: 97,
    h: 28,
    phoneH: 23,
  },
  {
    outlet: "MIT Technology Review",
    href: "https://www.technologyreview.com/2026/03/02/1133814/i-checked-out-londons-biggest-ever-anti-ai-protest/",
    logo: `${ALLIANCE_IMAGES}/press/mit-technology-review.svg`,
    width: 184,
    height: 92,
    h: 32,
    phoneH: 26,
  },
  {
    outlet: "The Washington Post",
    href: "https://www.washingtonpost.com/technology/2026/09/10/years-they-warned-ai-could-kill-all-humans-now-people-are-listening/",
    logo: `${ALLIANCE_IMAGES}/press/washington-post.svg`,
    width: 463,
    height: 72,
    h: 20,
    phoneH: 16,
  },
  {
    outlet: "The New York Times",
    href: "https://www.nytimes.com/2026/09/09/technology/anthropic-researchers-raise-alarm.html",
    logo: `${ALLIANCE_IMAGES}/press/new-york-times.svg`,
    width: 185,
    height: 25,
    h: 22,
    phoneH: 18,
  },
  {
    outlet: "The Wall Street Journal",
    href: "https://www.wsj.com/livecoverage/anthropic-ipo-stock-market-today-11-19-2026/card/jacob-coxon-joins-protesters-outside-anthropic-s-hq-SW92kEX7NiQSdjzKRUqt",
    logo: `${ALLIANCE_IMAGES}/press/wsj.svg`,
    width: 797,
    height: 68,
    h: 13,
    phoneH: 11,
  },
  {
    outlet: "The Independent",
    href: "https://www.the-independent.com/tech/ai-safety-declaration-steve-bannon-b2932570.html",
    logo: `${ALLIANCE_IMAGES}/press/the-independent.svg`,
    width: 4909,
    height: 351,
    h: 15,
    phoneH: 12,
  },
];
