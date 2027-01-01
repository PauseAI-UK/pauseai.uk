import type { Body } from "./politician-houses";
import { UK_NATIONS, US_STATES } from "./content/regions";
import { PLACE_WORDS } from "./content/pauseai-uk/place-words";
import type { ConsentSettings } from "./supporters/contact-permissions";
import type { ProviderOf } from "./providers";
import {
  canOpen,
  STAFF_PARTS,
  STAFF_TREE,
  type Permission,
  type StaffPartId,
  type StaffPlace,
  type StaffSection,
} from "./staff-sections";

// The organisations the site serves, each with its own public site, staff
// pages and data (docs/code-rules.md, "Organisations"). Every row in the database belongs
// to one, by its `id` (the organisations table holds the same ids), and a
// query sees only its organisation's rows (lib/server/db.server.ts).
//
// Code asks whether an organisation has a part, or reads one of its
// settings, never which organisation it is: a new one needs only its entry
// here. tests/checks/organisations.test.ts fails on code elsewhere that
// compares an organisation's id or name.

/**
 * Where a country's places are found: what a supporter's postal code or town
 * is placed by, and what the supporters list's Near filter is looked up in.
 * Each is a class on the server too, by the same name
 * (lib/supporters/places.server.ts), which finds a place and looks up what a
 * run has waiting. Here are what the staff pages need to know of each:
 * whether a town is found only with its region beside it, "Lexington,
 * Kentucky", so a file of sign-ups can have a column for the region; and
 * what the Near filter takes, a postal code, and a town of the country's
 * or a city anywhere.
 *
 * - `postcodes-io`: postcodes.io, the UK's, asked for each postcode and town
 *   as it comes, which knows a town by its name alone.
 * - `postal-code-list`: the organisation's list of its country's postal
 *   codes, loaded whole by the postal codes job, in which a town is found
 *   with its region. Its Near filter finds a city anywhere in the world
 *   too, by its name, in the list of the world's cities
 *   (lib/supporters/cities.ts).
 *
 * And whether the postal codes job loads its list (`loaded`).
 */
const PLACE_SOURCES = {
  "postcodes-io": { townsNeedRegion: false, nearTakes: "code or town", loaded: false },
  "postal-code-list": { townsNeedRegion: true, nearTakes: "code or city", loaded: true },
} as const satisfies Record<string, { townsNeedRegion: boolean; nearTakes: NearTakes; loaded: boolean }>;

/** Where a country's places are found (PLACE_SOURCES). */
export type PlaceSource = keyof typeof PLACE_SOURCES;

/** What the supporters list's Near filter takes: a postal code, and a town of the country's, or a city anywhere in the world. */
export type NearTakes = "code or town" | "code or city";

/**
 * What differs by country: how its dates, times and numbers are written, whether it has
 * more than one time zone, so a time has to say which it's in, whether
 * a site has to ask before it sets a cookie, what it calls a postal
 * code, one and many, what it calls the regions its places are in, with
 * each one's name by its code (lib/content/regions.ts), where its
 * supporters' places are found (PLACE_SOURCES), its parliaments, whose
 * members an organisation with Politicians keeps (lib/politician-houses.ts),
 * and how its money is written: before an amount, and after a part of one.
 */
const COUNTRIES = {
  GB: {
    locale: "en-GB",
    timeZones: "one",
    cookieConsent: true,
    postalCode: { one: "postcode", many: "postcodes" },
    region: { label: "Nation", names: UK_NATIONS },
    places: "postcodes-io",
    parliaments: ["parliament", "scottish-parliament", "senedd", "ni-assembly"],
    money: { symbol: "£", part: "p" },
  },
  US: {
    locale: "en-US",
    timeZones: "several",
    cookieConsent: false,
    postalCode: { one: "ZIP code", many: "ZIP codes" },
    region: { label: "State", names: US_STATES },
    places: "postal-code-list",
    parliaments: [],
    money: { symbol: "$", part: "¢" },
  },
} as const satisfies Record<
  string,
  {
    locale: string;
    timeZones: "one" | "several";
    cookieConsent: boolean;
    postalCode: { one: string; many: string };
    region: { label: string; names: Readonly<Record<string, string>> };
    places: PlaceSource;
    parliaments: readonly Body[];
    money: { symbol: string; part: string };
  }
>;

export type Country = keyof typeof COUNTRIES;

/** A picture in `public/`, with its size, as next/image needs it. */
export type Picture = { src: string; width: number; height: number };

export type Organisation = {
  /** Its id in the database, which never changes, so it can be renamed. */
  id: number;
  name: string;
  /** Its name in an address: its theme's (styles/themes/), and its folders of pages, content and pictures. */
  slug: string;
  /** Its primary address. */
  origin: string;
  /** Its other addresses, such as with www. */
  otherHosts: readonly string[];
  /** The country it works in, which decides what COUNTRIES holds. */
  country: Country;
  /** The time zone its staff pages' times are in, as the IANA database names it. */
  timeZone: string;
  /** The email domains whose accounts can log in to its staff pages. */
  staffDomains: readonly string[];
  /** The sections and parts of the staff pages it has, as an admin ticks them for a person: "all", or a list. */
  parts: "all" | readonly Permission[];
  /**
   * Whether it's a chapter of PauseAI Global, whose contacts for it the
   * CiviCRM import reads, so Global's answers count for its people.
   */
  globalChapter: boolean;
  /**
   * Its calendar's page on Luma, which its Luma import reads, so where it
   * has one the import runs; none for an organisation that doesn't use
   * Luma. One with Events has one (lib/organisations.test.ts).
   */
  lumaCalendar: string | null;
  /** What it asks people about, by which ways, and the lists staff send to (lib/supporters/contact-permissions.ts). */
  consent: ConsentSettings;
  /**
   * Its email: the domain its mailboxes are at (`domain`), which the site's
   * own email is from (siteMailbox()), and which may not be its website's;
   * the Gmail a new mailing is sent from where it's connected, its staff's
   * shared account (`defaultSender`); and the postal address every email to
   * its supporters gives, where its country's law asks for one, as the US's
   * does of a commercial email (15 U.S.C. § 7704(a)(5)), or null where none
   * is given.
   */
  email: { domain: string; defaultSender: string; postalAddress: string | null };
  /** Who sends its texts (TextSettings), or null where it sends none. */
  texts: TextSettings | null;
  /** Who owns its events, and what its calendar's tags mean, for its Events part. */
  events: EventSettings;
  /**
   * Whether a key to an outside service that isn't pasted into its Keys page
   * is read from the environment, as its keys were before it had the page
   * (lib/server/organisation-keys.server.ts).
   */
  environmentKeys: boolean;
  /** What a person can open here before an admin ticks anything for them, as their first login or Add staff gives them. */
  newStaff: readonly Permission[];
  /** What its accent on the staff pages is called, as their words say it: "orange" (styles/tokens.css has the colour). */
  accentName: string;
  /**
   * What's at the top of its staff pages: its `mark`, a small square
   * picture, which a folded sidebar shows alone, or null for none, and its
   * `name` beside the mark, in words.
   */
  staffTitle: { mark: Picture | null; name: string };
};

/**
 * An organisation's events (lib/events/): who owns one when nobody on staff
 * has chosen, and what its Luma calendar's tags mean.
 */
/**
 * Who sends an organisation's texts, and what that provider charges it for
 * each text delivered, in a hundredth of its money (pence, cents), by the
 * provider's price list from `since`, an ISO date, as it may change.
 */
export type TextSettings = { provider: ProviderOf<"text">; each: number; since: string };

export type EventSettings = {
  /**
   * Who owns an event when nobody on staff has chosen: the first rule whose
   * place the event is in, by its city or one of its tags, or else the
   * default owner (lib/events/owners.ts).
   */
  owners: { default: string; byPlace: readonly { place: string; owner: string }[] };
  /**
   * The tags that aren't places, by their names on its calendar, or null
   * for one it hasn't: renaming one there means renaming it here, or it's
   * taken for a place. `online` is for events held online, `bigEvents` for
   * those people come to from far away, and `marches` for its campaign's
   * marches that are ready to be seen, which only staff give.
   */
  onlineTag: string | null;
  bigEventsTag: string | null;
  marchesTag: string | null;
  /**
   * The words that mean each place tag, as an event's name, city or region
   * says them (lib/events/tags.ts): PauseAI UK's are its local groups' too
   * (lib/content/pauseai-uk/place-words.ts).
   */
  placeWords: Readonly<Record<string, readonly string[]>>;
};

/** The organisations, in the order of their ids. */
export const ORGANISATIONS: readonly [Organisation, Organisation] = [
  {
    id: 1,
    name: "PauseAI UK",
    slug: "pauseai-uk",
    origin: "https://pauseai.uk",
    otherHosts: ["www.pauseai.uk"],
    country: "GB",
    timeZone: "Europe/London",
    staffDomains: ["pauseai.uk"],
    parts: "all",
    globalChapter: true,
    lumaCalendar: "https://luma.com/pauseai.uk",
    consent: {
      ways: { newsletter: ["email", "text"], events: ["email", "text"], volunteering: ["email", "text", "call"] },
      lists: ["updates", "updates-luma", "volunteering"],
    },
    email: { domain: "pauseai.uk", defaultSender: "policy@pauseai.uk", postalAddress: null },
    // A marketing message to the UK on Meta's GBP rate card from 1 October 2026, checked 9 November 2026 (the rate
    // cards are linked from https://developers.facebook.com/docs/whatsapp/pricing#rate-cards-and-volume-tiers).
    // Meta may change it on the first of any quarter.
    texts: { provider: "whatsapp", each: 4.58, since: "2026-10-01" },
    events: {
      owners: { default: "joseph@pauseai.uk", byPlace: [{ place: "Oxford", owner: "sean@pauseai.uk" }] },
      onlineTag: "Online",
      bigEventsTag: "Big events",
      marchesTag: null,
      placeWords: PLACE_WORDS,
    },
    environmentKeys: true,
    newStaff: ["outreach/press", "politicians/asks"],
    accentName: "orange",
    staffTitle: {
      mark: { src: "/pauseai-uk/images/logos/Pause-Symbol.svg", width: 616, height: 616 },
      name: "PauseAI",
    },
  },
  {
    id: 2,
    name: "March to Freeze AI",
    slug: "safeai-us",
    origin: "https://marchtofreeze.ai",
    // The march's other domains, the alliance's own, and those of the names it had before, each redirecting to the march's.
    otherHosts: [
      "www.marchtofreeze.ai",
      "marchtofreezeai.org",
      "www.marchtofreezeai.org",
      "marchtofreezeai.com",
      "www.marchtofreezeai.com",
      "safeaialliance.us",
      "www.safeaialliance.us",
      "aitreaty.now",
      "www.aitreaty.now",
    ],
    country: "US",
    timeZone: "America/Los_Angeles",
    staffDomains: ["pauseai.uk", "marchtofreeze.ai"],
    parts: [
      "supporters/people",
      "supporters/import-sign-ups",
      "supporters/broadcasts",
      "supporters/blocked-addresses",
      "outreach/events",
      "admin/scheduled-jobs",
      "admin/audit-log",
      "admin/errors",
      "admin/sent-emails",
      "admin/accounts",
      "admin/keys",
    ],
    globalChapter: false,
    lumaCalendar: "https://luma.com/marchtofreezeai",
    // Texts are the march sign-up's tick alone: a number given to Luma isn't a yes to texts in the US. Following its
    // Luma calendar is a yes to events, so it puts someone on Updates.
    consent: {
      ways: { newsletter: ["email", "text"], events: ["email"], volunteering: [] },
      lists: ["updates-events"],
    },
    // Its email is at the march's domain, as its website is. The postal address is its fiscal sponsor's.
    email: {
      domain: "marchtofreeze.ai",
      defaultSender: "hello@marchtofreeze.ai",
      postalAddress: "Ban RSI, 2108 N St, Ste N, Sacramento CA 95816",
    },
    texts: null,
    // Its calendar has no tags, so its events aren't tagged.
    events: {
      owners: { default: "joseph@pauseai.uk", byPlace: [] },
      onlineTag: null,
      bigEventsTag: null,
      marchesTag: "Marches",
      placeWords: {},
    },
    environmentKeys: false,
    newStaff: [],
    accentName: "blue",
    staffTitle: {
      mark: null,
      name: "March to Freeze AI",
    },
  },
];

/** Whether this is a build on fixture data, as the build itself says (FIXTURE_BUILD, next.config.ts), in the browser's code too. */
export const FIXTURE_BUILD = process.env.FIXTURE_BUILD === "1";

/**
 * Where a build on fixture data serves each organisation but the one any
 * address works as, by the organisation's own host: an address each, as the
 * live site has, which whoever started the build chose (FIXTURE_ORIGINS,
 * lib/server/fixtures/fixture-env.mjs). None on any other build.
 */
export const FIXTURE_ORIGINS: Readonly<Record<string, string>> = FIXTURE_BUILD
  ? (JSON.parse(process.env.FIXTURE_ORIGINS || "{}") as Record<string, string>)
  : {};

/**
 * Each by name: PauseAI UK, whose pages app/(sites)/pauseai-uk/ holds, and
 * March to Freeze AI, whose page is its march's (lib/site-hosts.ts).
 */
export const [PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION] = ORGANISATIONS;

/**
 * The organisation an address that's no organisation's own works as, such
 * as a deploy preview's or a local server's: the first.
 */
export const DEFAULT_ORGANISATION = ORGANISATIONS[0];

/** An organisation's addresses: its origin's host, then its others. */
export function hostsOf(organisation: Organisation): string[] {
  return [new URL(organisation.origin).host, ...organisation.otherHosts];
}

/**
 * Where an organisation's pages are on a build whose own address is
 * `build`, its origin (SITE_ORIGIN, next.config.ts). On the live site
 * (`live`) each organisation is at its own origin. A build on fixture data
 * serves each it was told of at an address of its own (`served`,
 * FIXTURE_ORIGINS). Any other, and any other build, such as a deploy
 * preview, has it at the build's own address, which serves every
 * organisation's pages.
 */
export function addressOn(
  organisation: Organisation,
  build: string,
  live: boolean,
  served: Readonly<Record<string, string>> = FIXTURE_ORIGINS,
): string {
  return live ? organisation.origin : (served[new URL(organisation.origin).host] ?? build);
}

/**
 * The address of `path` on `organisation`'s site, as a link from a page of
 * `from`'s: null when they're the same organisation, as the page is then
 * on the site the link would be on.
 */
export function pageElsewhere(from: Organisation, organisation: Organisation, path: string): string | null {
  return organisation === from ? null : `${organisation.origin}${path}`;
}

/**
 * The site's own mailboxes at an organisation, at its email's domain:
 * `noreply`, which the site's alerts to staff and the replies it forwards
 * come from, and which nobody reads; and `hello`, its staff's shared
 * mailbox, which its broadcasts and the contact preferences page's emails
 * come from, so replies reach a person.
 */
export function siteMailbox(organisation: Organisation, mailbox: "noreply" | "hello"): string {
  return `${mailbox}@${organisation.email.domain}`;
}

/**
 * Whether `address` is a mailbox only the site sends from, any
 * organisation's `noreply`, so mail from it is the site's own coming back
 * round. Never `hello`, which staff write from as well.
 */
export function isSiteNoreply(address: string): boolean {
  return ORGANISATIONS.some((organisation) => siteMailbox(organisation, "noreply") === address.trim().toLowerCase());
}

/**
 * Whether `address` is at the organisation's own domain, its email's, as
 * a mailbox must be to connect its Gmail there: @pauseai.uk at PauseAI UK,
 * @marchtofreeze.ai at March to Freeze AI.
 */
export function isOwnAddress(organisation: Organisation, address: string): boolean {
  return address.trim().toLowerCase().split("@")[1] === organisation.email.domain;
}

/** Who an email to an organisation's supporters is from, where its replies come back: its name, at its `hello` mailbox. */
export function broadcastSenderOf(organisation: Organisation): { name: string; email: string } {
  return { name: organisation.name, email: siteMailbox(organisation, "hello") };
}

/** The organisation whose address `host` is, or none. */
export function organisationOfHost(host: string): Organisation | undefined {
  return ORGANISATIONS.find((organisation) => hostsOf(organisation).includes(host));
}

/** The organisation with this id: one the database holds, so it throws for any other. */
export function organisationById(id: number): Organisation {
  const found = ORGANISATIONS.find((organisation) => organisation.id === id);
  if (!found) throw new Error(`No organisation has the id ${id}`);
  return found;
}

/** How an organisation's country writes dates, times and numbers, as Intl names it: "en-GB". */
export function localeOf(organisation: Organisation): string {
  return COUNTRIES[organisation.country].locale;
}

/** Whether an organisation's country has more than one time zone, so its times say which they're in. */
export function hasSeveralTimeZones(organisation: Organisation): boolean {
  return COUNTRIES[organisation.country].timeZones === "several";
}

/** Whether an organisation's site has to ask before it sets a cookie that isn't needed, as its country's law has it. */
export function asksCookieConsent(organisation: Organisation): boolean {
  return COUNTRIES[organisation.country].cookieConsent;
}

/** How an organisation's country writes money: the symbol before an amount, and after a hundredth of one ("£", "p"). */
export function moneyOf(organisation: Organisation): { symbol: string; part: string } {
  return COUNTRIES[organisation.country].money;
}

/** What an organisation's country calls a postal code, one and many, as the staff pages' words say it: "ZIP code", "ZIP codes". */
export function postalCodeNameOf(organisation: Organisation): { one: string; many: string } {
  return COUNTRIES[organisation.country].postalCode;
}

/** Whether an organisation's address serves the API's routes (app/api/), which are all PauseAI UK's: the one any address works as. */
export function servesApi(organisation: Organisation): boolean {
  return organisation === DEFAULT_ORGANISATION;
}

/**
 * Where the API's routes are on a build whose own address is `build`: at
 * the address of the organisation that serves them (servesApi()), as
 * addressOn() has it.
 */
export function apiAddressOn(build: string, live: boolean): string {
  return addressOn(DEFAULT_ORGANISATION, build, live);
}

/**
 * What an organisation's country calls the regions its places are in, as a
 * column or filter of the staff pages is labelled ("Nation", "State"), and
 * each one's name by the code a place is kept with.
 */
export function regionsOf(organisation: Organisation): { label: string; names: Readonly<Record<string, string>> } {
  return COUNTRIES[organisation.country].region;
}

/** Where an organisation's supporters' places are found (PLACE_SOURCES). */
export function placeSourceOf(organisation: Organisation): PlaceSource {
  return COUNTRIES[organisation.country].places;
}

/** What an organisation's supporters list's Near filter takes: a postal code alone, or a town too. */
export function nearTakes(organisation: Organisation): NearTakes {
  return PLACE_SOURCES[placeSourceOf(organisation)].nearTakes;
}

/**
 * Whether a town in `country` is found only with its region beside it,
 * "Lexington, Kentucky", so a file of its people can have a column for the
 * region.
 */
export function townsHaveRegions(country: Country): boolean {
  return PLACE_SOURCES[COUNTRIES[country].places].townsNeedRegion;
}

/** Whether the postal codes job loads an organisation's list of its country's postal codes (PLACE_SOURCES). */
export function loadsPostalCodes(organisation: Organisation): boolean {
  return PLACE_SOURCES[placeSourceOf(organisation)].loaded;
}

/** Whether `body` is one of the parliaments of an organisation's country, whose members it can keep. */
export function hasParliament(organisation: Organisation, body: Body): boolean {
  const parliaments: readonly Body[] = COUNTRIES[organisation.country].parliaments;
  return parliaments.includes(body);
}

/**
 * An organisation's Luma calendar, where only one that has it can be: its
 * Events, its Luma import, and the Luma card of its contact preferences
 * page, for someone on the calendar. Throws for one with none.
 */
export function lumaCalendarOf(organisation: Organisation): string {
  if (organisation.lumaCalendar === null) throw new Error(`${organisation.name} has no Luma calendar`);
  return organisation.lumaCalendar;
}

/** Whether an organisation has any staff pages: a part of them. */
export function hasStaffPages(organisation: Organisation): boolean {
  return organisation.parts === "all" || organisation.parts.length > 0;
}

/** Whether an organisation has a part, itself or by having its section. */
export function hasPart(organisation: Organisation, part: StaffPartId): boolean {
  if (organisation.parts === "all") return true;
  return organisation.parts.some((each) => each === part || each === part.split("/")[0]);
}

/**
 * Whether an organisation's staff pages have a place: a part it has, or
 * one of the two pages outside the tree, the dashboard and Your account,
 * which every organisation with staff pages has.
 */
export function hasPlace(organisation: Organisation, place: StaffPlace): boolean {
  if (place === "dashboard" || place === "me") return hasStaffPages(organisation);
  return hasPart(organisation, place);
}

/**
 * What a person's ticks, `permissions`, open at an organisation: as ticked,
 * where it has every part; else each part it has that they open, so a
 * ticked section opens only the organisation's parts of it.
 */
export function permissionsAt(organisation: Organisation, permissions: readonly Permission[]): Permission[] {
  if (organisation.parts === "all") return [...permissions];
  return STAFF_PARTS.filter((part) => hasPart(organisation, part) && canOpen(permissions, part));
}

/** The staff pages' tree as an organisation has it: each section with the parts it has, and no section it has none of. */
export function treeOf(organisation: Organisation): StaffSection[] {
  return STAFF_TREE.map((section) => ({
    ...section,
    parts: section.parts.filter((part) => hasPart(organisation, part.id)),
  })).filter((section) => section.parts.length > 0);
}
