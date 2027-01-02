// The March to Freeze AI, a site of its own
// (app/(sites)/safeai-us/), on the marches' pages' sections: its facts, and the words
// it says in place of the UK march's.
import { MARCHES, type March } from "@/lib/marches";
import { ALLIANCE_ORGANISATION, siteMailbox } from "@/lib/organisations";
import { ALLIANCE_IMAGES, ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { everyCity } from "../march-places";
import { ORGANISER_WIDTHS, readyPhoto, STAIRCASE_WIDTHS } from "./photos";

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

/** The page's title in a browser's tab and a search engine, with what `march`, its march as it stands, is called and when it is. */
export const freezeTitle = (march: Pick<March, "name" | "dateShort">) => `${march.name} — ${march.dateShort}`;

/** What a search engine or a shared link says of the page: when `march`, its march as it stands, is, and every city there's one in. */
export const freezeDescription = (march: Pick<March, "dateLong">) =>
  `Join the biggest ever demonstration for AI safety. ${march.dateLong}, in ${everyCity("san-francisco")}.`;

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

/** Who organises the marches, each with where they do, a city or a country, and their photo, a square. */
export const freezeOrganisers = [
  { name: "Joseph Miller", place: "London", photo: "joseph-miller.jpg" },
  { name: "Jan-Erik Vinje", place: "Oslo", photo: "jan-erik-vinje.jpg" },
  { name: "Armin Gruber", place: "Germany", photo: "armin-gruber.jpg" },
  { name: "Markus Weiss", place: "Germany", photo: "markus-weiss.jpg" },
  { name: "Peter Horniak", place: "Canberra", photo: "peter-horniak.jpg" },
].map((organiser) => ({
  ...organiser,
  photo: readyPhoto(`${ALLIANCE_IMAGES}/organisers/${organiser.photo}`, ORGANISER_WIDTHS),
}));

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
