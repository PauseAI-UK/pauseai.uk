// The March to Freeze AI in San Francisco, a site of its own
// (app/(sites)/safeai-us/), on the marches' pages' sections: its facts, and the words
// it says in place of the UK march's.
import { MARCHES } from "@/lib/marches";
import { ALLIANCE_IMAGES, ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { marchFormCopy, type MarchFormCopy } from "../march-form";
import { readyPhoto, STAIRCASE_WIDTHS } from "./photos";

/** The March to Freeze AI, at the root of Safe AI Alliance US's site. Its route isn't settled, and its page links to no Luma event. */
export const freezeMarch = MARCHES["freeze-2027-02"];

/** Safe AI Alliance US's site, whose page the march's is. */
export const freezeSite = { name: "Safe AI Alliance US", url: ALLIANCE_ORIGIN };

/** What a search engine or a shared link says of the page. */
export const freezeDescription = `Join the biggest ever demonstration for AI safety. ${freezeMarch.dateLong}, ${freezeMarch.city}.`;

/** A photo in a panel of the hero, and the part of it the panel shows, as an object-position. */
export type HeroPanel = { src: string; position: string };

/** The hero's photos in quarters: the first two down the left, behind the words, so darkened; the other two down the right. */
export const freezeHeroPhotos: HeroPanel[] = [
  { src: `${ALLIANCE_IMAGES}/hero/hero-march.jpg`, position: "56% 50%" },
  { src: `${ALLIANCE_IMAGES}/hero/ai-treaty-now-banner.jpg`, position: "45% 75%" },
  { src: `${ALLIANCE_IMAGES}/hero/crowd-signs.jpg`, position: "62% 50%" },
  { src: `${ALLIANCE_IMAGES}/hero/stop-the-ai-race-march.avif`, position: "44% 50%" },
];

/** The second of its demands, beside the global treaty. */
export const freezeLaw = {
  heading: "California’s AB 1 and SB 27",
  body: (
    <p>
      We support California&rsquo;s AB 1 and SB 27 as a starting point. They aren&rsquo;t strong enough by themselves to
      stop the danger, but they would be real steps forward.
    </p>
  ),
};

/** How to help before the day. */
export const freezeInvolved = (
  <p>
    Find canvassing and other volunteering events on our Luma calendar, if you&rsquo;re interested in helping to spread
    the word.
  </p>
);

/**
 * The form's words, with a ZIP code and no city, and nothing under the
 * phone number but its tick box, which says what the number is for. It has no Luma event to
 * offer when registering fails, and there's no privacy policy yet, so the
 * form has no privacy line.
 */
export const freezeFormCopy: MarchFormCopy = {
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
  consent: "Text me updates from Safe AI Alliance US. Message and data rates may apply. Reply STOP to stop.",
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
export const freezeRegisteredCopy = {
  title: "You’re registered. Thank you!",
  detail: (email: string) =>
    `We’ll send updates about the march to ${email}. See you on ${freezeMarch.dateLong} in ${freezeMarch.city}!`,
};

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
