// The March for an AI Treaty in San Francisco, a site of its own
// (app/(sites)/ai-treaty-now/), on the marches' pages' sections: its facts, and the words
// it says in place of the UK march's.
import { TREATY_IMAGES, TREATY_ORIGIN } from "@/lib/site-hosts";
import type { MarchFormAsks } from "@/lib/march-registration";
import type { FormName } from "@/lib/supporters/forms";
import { marchFormCopy, type MarchFormCopy } from "../march-form";
import type { March } from "../pauseai-uk/march";
import { readyPhoto, STAIRCASE_WIDTHS } from "./photos";

/** Saturday 13 February 2027, 12pm to 3pm in San Francisco (PST), at the root of AI Treaty Now's site. Its route isn't settled, and its page links to no Luma event (lib/events/march.server.ts has the one its form registers people for). */
export const treatyMarch: March = {
  name: "March for an AI Treaty",
  path: "/",
  lumaUrl: "",
  startAt: "2027-02-13T20:00:00Z",
  endAt: "2027-02-13T23:00:00Z",
  route: null,
  dateLong: "Saturday, February 13, 2027",
  dateShort: "Sat, Feb 13, 2027",
  dateWritten: "February 13, 2027",
  dateIso: "2027-02-13",
  // No-break spaces, and a word joiner after the hyphen, which a line could
  // otherwise break after, so the times stay on one line wherever words wrap.
  time: "12:00\u00a0PM\u00a0-\u2060\u00a03:00\u00a0PM",
  city: "San Francisco",
  image: `${TREATY_IMAGES}/hero/hero-march.jpg`,
};

/** AI Treaty Now's site, whose page the march's is. */
export const treatySite = { name: "AI Treaty Now", url: TREATY_ORIGIN };

/** What a search engine or a shared link says of the page. */
export const treatyDescription = `Join the biggest ever demonstration for AI safety. ${treatyMarch.dateLong}, ${treatyMarch.city}.`;

/** A photo in a panel of the hero, and the part of it the panel shows, as an object-position. */
export type HeroPanel = { src: string; position: string };

/** The hero's photos in quarters: the first two down the left, behind the words, so darkened; the other two down the right. */
export const treatyHeroPhotos: HeroPanel[] = [
  { src: `${TREATY_IMAGES}/hero/hero-march.jpg`, position: "56% 50%" },
  { src: `${TREATY_IMAGES}/hero/ai-treaty-now-banner.jpg`, position: "45% 75%" },
  { src: `${TREATY_IMAGES}/hero/crowd-signs.jpg`, position: "62% 50%" },
  { src: `${TREATY_IMAGES}/hero/stop-the-ai-race-march.avif`, position: "44% 50%" },
];

/** The second of its demands, beside the global treaty. */
export const treatyLaw = {
  heading: "California’s AB 1 and SB 27",
  body: (
    <p>
      We support California&rsquo;s AB 1 and SB 27 as a starting point. They aren&rsquo;t strong enough by themselves to
      stop the danger, but they would be real steps forward.
    </p>
  ),
};

/** How to help before the day. */
export const treatyInvolved = (
  <p>
    Find canvassing and other volunteering events on our Luma calendar, if you&rsquo;re interested in helping to spread
    the word.
  </p>
);

/** The form its sign-ups are kept as (form_entries.form). */
export const TREATY_MARCH_FORM = "march-2027-02" satisfies FormName;

/**
 * What its form asks: a ZIP code, which it has to have and which has to be
 * a real one, no city, as a ZIP code says the town and state, and one tick
 * under the phone number, for texts alone, as the US asks none before an
 * email.
 */
export const treatyFormAsks: MarchFormAsks = { city: false, postcode: "listed", consent: "texts" };

/**
 * The form's words, with a ZIP code and no city, and nothing under the
 * phone number but its tick box, which says what the number is for. It has no Luma event to
 * offer when registering fails, and there's no privacy policy yet, so the
 * form has no privacy line.
 */
export const treatyFormCopy: MarchFormCopy = {
  head: "Count me in",
  count: "registered so far",
  name: "Full name",
  email: "Email address",
  phone: "Phone",
  city: "",
  postcode: "ZIP code",
  optional: "Optional",
  phoneHint: "",
  cityHint: "",
  postcodeHint: "For district-based campaigns",
  // What US carriers' guidance asks a box that agrees to texts to say: who the texts are from, that message and
  // data rates may apply, and that replying STOP ends them. How often they come, and HELP, are for the first text.
  consent: "Text me updates from AI Treaty Now. Message and data rates may apply. Reply STOP to stop.",
  honeypot: "Leave this empty",
  submit: "Register",
  submitting: "Registering…",
  failed: marchFormCopy.failed,
  lumaFallback: "",
  privacy: "",
  privacyLink: "",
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
  },
};

/** What takes the form's place once someone has registered: that they have, and that they'll hear from us at `email`. */
export const treatyRegisteredCopy = {
  title: "You’re registered. Thank you!",
  detail: (email: string) =>
    `We’ll send updates about the march to ${email}. See you on ${treatyMarch.dateLong} in ${treatyMarch.city}!`,
};

/**
 * The photo staircase's four columns, of two photos each, from Ban RSI's and
 * Stop the AI Race's protests, as their ready-made copies.
 */
export const treatyStaircasePhotos = [
  ["ban-rsi-holding-sign.jpg", "stop-the-ai-race-dc.jpg"],
  ["stop-the-ai-race-be-prepared.jpg", "ban-rsi-race-off-a-cliff.jpg"],
  ["ban-rsi-stop-sign.jpg", "stop-the-ai-race-make-a-deal.jpg"],
  ["stop-the-ai-race-megaphone.jpg", "stop-the-ai-race-handshake.jpg"],
].map((column) => column.map((photo) => readyPhoto(`${TREATY_IMAGES}/staircase/${photo}`, STAIRCASE_WIDTHS)));

/**
 * The press under the photo staircase: stories on the protests of the groups
 * marching, each by its outlet's wordmark.
 */
export const treatyPress = [
  {
    outlet: "BBC",
    href: "https://youtu.be/-0CRojvk1FE?t=146",
    logo: `${TREATY_IMAGES}/press/bbc.svg`,
    width: 560,
    height: 160,
    h: 22,
    phoneH: 18,
  },
  {
    outlet: "The Guardian",
    href: "https://www.theguardian.com/technology/2026/nov/19/anthropic-ipo-protests",
    logo: `${TREATY_IMAGES}/press/the-guardian.svg`,
    width: 295,
    height: 97,
    h: 28,
    phoneH: 23,
  },
  {
    outlet: "MIT Technology Review",
    href: "https://www.technologyreview.com/2026/03/02/1133814/i-checked-out-londons-biggest-ever-anti-ai-protest/",
    logo: `${TREATY_IMAGES}/press/mit-technology-review.svg`,
    width: 184,
    height: 92,
    h: 32,
    phoneH: 26,
  },
  {
    outlet: "The Washington Post",
    href: "https://www.washingtonpost.com/technology/2026/09/10/years-they-warned-ai-could-kill-all-humans-now-people-are-listening/",
    logo: `${TREATY_IMAGES}/press/washington-post.svg`,
    width: 463,
    height: 72,
    h: 20,
    phoneH: 16,
  },
  {
    outlet: "The New York Times",
    href: "https://www.nytimes.com/2026/09/09/technology/anthropic-researchers-raise-alarm.html",
    logo: `${TREATY_IMAGES}/press/new-york-times.svg`,
    width: 185,
    height: 25,
    h: 22,
    phoneH: 18,
  },
  {
    outlet: "The Wall Street Journal",
    href: "https://www.wsj.com/livecoverage/anthropic-ipo-stock-market-today-11-19-2026/card/jacob-coxon-joins-protesters-outside-anthropic-s-hq-SW92kEX7NiQSdjzKRUqt",
    logo: `${TREATY_IMAGES}/press/wsj.svg`,
    width: 797,
    height: 68,
    h: 13,
    phoneH: 11,
  },
  {
    outlet: "The Independent",
    href: "https://www.the-independent.com/tech/ai-safety-declaration-steve-bannon-b2932570.html",
    logo: `${TREATY_IMAGES}/press/the-independent.svg`,
    width: 4909,
    height: 351,
    h: 15,
    phoneH: 12,
  },
];
