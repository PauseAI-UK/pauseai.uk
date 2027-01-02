// Every march, each one's facts in one place (MARCHES): its organisation,
// its Luma event, its form, when and where it is, and either its sign-up,
// while it's to come, or its record, once it's over. Its date is written
// once, as when it starts and ends, and every way the pages say it is
// worked out from that, in its organisation's country's way (marchDates).
// A march to come is when its Luma event says, and called what it's called,
// where Luma can say, and the pages ask that (marchNow(),
// lib/events/march.server.ts): what's written here is what they show when
// it can't.
// The marches' pages (app/(sites)/pauseai-uk/(march)/, app/(sites)/safeai-us/),
// their forms' specs (lib/events/march-register.server.ts) and their counts
// (lib/events/march.server.ts) all read it. A sign-up's link preview is a
// picture with the date and time written here in it, which doesn't follow
// Luma: after changing them, here or on Luma, run `npm run march:preview`.
import { marchFormAsks } from "./content/march-form";
import { MARCH_PATH } from "./content/pauseai-uk/redirect-addresses";
import { ABROAD_ASKS, type MarchFormAsks, type SignupAsks } from "./march-registration";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION, type Country, type Organisation } from "./organisations";
import { ALLIANCE_IMAGES } from "./site-hosts";
import { zoneName } from "./staff-time";
import type { EmailBoxForm, FormName } from "./supporters/forms";

/** Where a march starts or ends. */
export type MarchStop = {
  name: string;
  /** The rest of its address, after its name. */
  area: string;
  postcode: string;
};

/** A film of a march: the file, a photo of the march to show until it's played, and what it is, for a screen reader. */
export type MarchFilm = { src: string; poster: string; label: string };

/**
 * How a march's form signs someone up, while the march is to come: what it
 * asks, how it tells a bot from a person, and the turnout we hope for.
 * Everyone it keeps is told they're registered, whatever Luma said, as the
 * Luma import registers on Luma later those it didn't take
 * (RETRY_REGISTERING_FOR).
 */
export type MarchSignup = {
  asks: MarchFormAsks | SignupAsks;
  /** A hidden field alone, or with Turnstile too. */
  guard: "honeypot" | "honeypot-and-turnstile";
  /** Its form, if its box is a yes to email, for the email to someone who has stopped our bulk email. */
  bulkNotice: EmailBoxForm | null;
  /** The turnout we hope for, as its page's figures give it; null for a march whose page gives none. */
  goal: string | null;
};

/** A march's record, once it's over: a photo of the day, its title in two parts, what we said of it, its turnout and its film. */
export type MarchRecord = {
  photo: string;
  title: [string, string];
  lede: string;
  said: string[];
  turnout: string;
  film: MarchFilm;
};

/** A march, as it's written. */
type MarchEntry = {
  /** Whose march it is, whose Luma key reads its count. */
  organisation: Organisation;
  name: string;
  /** Its page. */
  path: string;
  /** Its Luma event, which its form registers people for and whose guests its page counts. */
  lumaEventId: string;
  /** Its page on Luma, which its page offers; null for one whose page offers none. */
  lumaUrl: string | null;
  /** The form its sign-ups are kept as (form_entries.form). */
  form: FormName;
  startAt: string;
  endAt: string;
  /** Where it is, as the IANA database names its zone, for its date and time. */
  timeZone: string;
  /** Where it starts and ends: null until that's settled. */
  route: { start: MarchStop; end: MarchStop } | null;
  city: string;
  /** The country it's in, by its two-letter code (ISO 3166), which needn't be its organisation's. */
  country: string;
  /** A picture of it, for search engines' event listings. */
  image: string;
  /** Its sign-up, null once it's over. */
  signup: MarchSignup | null;
  /** Its record, null until it's over. */
  record: MarchRecord | null;
};

/** The ways the pages say when a march is. */
export type MarchDates = {
  /** The date as its page shows it: "Saturday 13th March, 2027". */
  dateLong: string;
  /** "Sat 13 Mar 2027". */
  dateShort: string;
  /** Written out, as the turnout figures' dates are: "13th March 2027". */
  dateWritten: string;
  /** For <time dateTime>. */
  dateIso: string;
  /** From when to when: "12:00 PM - 3:00 PM". */
  time: string;
  /** The zone those times are in, as its country names one beside a time (zoneName()): "PT", "GMT". */
  zone: string;
};

export type March = MarchEntry & MarchDates;

/** The parts of a moment, in `timeZone`, as `locale` names them. */
function parts(at: Date, locale: string, timeZone: string, options: Intl.DateTimeFormatOptions) {
  const named = new Intl.DateTimeFormat(locale, { ...options, timeZone }).formatToParts(at);
  return Object.fromEntries(named.map(({ type, value }) => [type, value])) as Record<
    Intl.DateTimeFormatPartTypes,
    string
  >;
}

/** A day of the month with its English ordinal: "21st", "10th". */
function ordinal(day: string): string {
  const suffix = { one: "st", two: "nd", few: "rd", other: "th", zero: "th", many: "th" } as const;
  return `${day}${suffix[new Intl.PluralRules("en", { type: "ordinal" }).select(Number(day))]}`;
}

/** A moment as a clock in `timeZone`, its hour and minutes, with AM or PM. */
function clock(at: Date, locale: string, timeZone: string): { time: string; half: string } {
  const { hour, minute, dayPeriod } = parts(at, locale, timeZone, { hour: "numeric", minute: "2-digit", hour12: true });
  return { time: `${hour}:${minute}`, half: dayPeriod.toUpperCase() };
}

/** How each country's pages say when a march is, but for its date for <time> and its zone's name, which every country's has one way. */
const DATE_WORDS: Record<Country, (start: Date, end: Date, timeZone: string) => Omit<MarchDates, "dateIso" | "zone">> =
  {
    GB: (start, end, timeZone) => {
      const { weekday, day, month, year } = parts(start, "en-GB", timeZone, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
      const short = parts(start, "en-GB", timeZone, { weekday: "short", month: "short" });
      const [from, to] = [clock(start, "en-GB", timeZone), clock(end, "en-GB", timeZone)];
      return {
        dateLong: `${weekday} ${ordinal(day)} ${month}, ${year}`,
        dateShort: `${short.weekday} ${day} ${short.month} ${year}`,
        dateWritten: `${ordinal(day)} ${month} ${year}`,
        time: `${from.time} ${from.half} - ${to.time} ${to.half}`,
      };
    },
    US: (start, end, timeZone) => {
      const said = (options: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat("en-US", { ...options, timeZone }).format(start);
      const [from, to] = [clock(start, "en-US", timeZone), clock(end, "en-US", timeZone)];
      return {
        dateLong: said({ weekday: "long", month: "long", day: "numeric", year: "numeric" }),
        dateShort: said({ weekday: "short", month: "short", day: "numeric", year: "numeric" }),
        dateWritten: said({ month: "long", day: "numeric", year: "numeric" }),
        // No-break spaces, and a word joiner after the hyphen, which a line could
        // otherwise break after, so the times stay on one line wherever words wrap.
        time: `${from.time} ${from.half} -⁠ ${to.time} ${to.half}`,
      };
    },
  };

/** The ways the pages say when `march` is, from when it starts and ends, in its organisation's country's way. */
export function marchDates(march: Pick<MarchEntry, "organisation" | "startAt" | "endAt" | "timeZone">): MarchDates {
  const [start, end] = [new Date(march.startAt), new Date(march.endAt)];
  // Canada's English writes a date as yyyy-mm-dd.
  const dateIso = new Intl.DateTimeFormat("en-CA", { timeZone: march.timeZone }).format(start);
  return {
    ...DATE_WORDS[march.organisation.country](start, end, march.timeZone),
    dateIso,
    zone: zoneName(start, march.organisation, march.timeZone),
  };
}

/** A march, with the ways the pages say when it is. */
const dated = <Entry extends MarchEntry>(entry: Entry): Entry & MarchDates => ({ ...entry, ...marchDates(entry) });

/** When a march is: when it starts and ends, and the zone its date and times are said in. */
export type MarchWhen = Pick<MarchEntry, "startAt" | "endAt" | "timeZone">;

/**
 * `march` at `when`, in every way the pages say that: for a march whose
 * Luma event says other than what's written here (marchNow(),
 * lib/events/march.server.ts).
 */
export function marchAt<M extends March>(march: M, when: MarchWhen): M {
  return { ...march, ...when, ...marchDates({ organisation: march.organisation, ...when }) };
}

/**
 * A march's name as its Luma event's name gives it: the event's name without
 * a year at its end, or a city after a colon, which the pages say beside it,
 * as Luma's "March to Freeze AI 2027" and "March to Freeze AI: NYC" are the
 * March to Freeze AI.
 */
export function marchNameOf(eventName: string): string {
  return eventName.replace(/:\s.*$/, "").replace(/\s+\d{4}$/, "");
}

/**
 * `march` under `name`: for a march whose Luma event is called other than
 * what's written here (marchNow(), lib/events/march.server.ts).
 */
export function marchNamed<M extends March>(march: M, name: string): M {
  return { ...march, name };
}

/**
 * A march's name in the two parts a hero's title has, the second the part
 * it marks: its last two words, after the rest, so "March Against" and "AI
 * Extinction", "March to" and "Freeze AI". A name of two words is a word
 * each, and one of a single word is all in the marked part.
 */
export function marchTitle(name: string): [string, string] {
  const words = name.trim().split(/\s+/);
  const marked = words.length > 2 ? 2 : 1;
  return [words.slice(0, -marked).join(" "), words.slice(-marked).join(" ")];
}

/**
 * What a page's words say of a march, as words alone, which a page drawn
 * on the server can hand one drawn in the browser: its name, where it is,
 * and when, as its country says it.
 */
export type MarchSaid = Pick<March, "name" | "city" | "dateLong" | "time" | "zone">;

/** What a page's words say of `march`. */
export function marchSaid({ name, city, dateLong, time, zone }: March): MarchSaid {
  return { name, city, dateLong, time, zone };
}

/**
 * What the March to Freeze AI's marches in the US share: they're all at the
 * root of March to Freeze AI's site, and ask the same things, so their
 * sign-ups are kept as one form. Which march one is for is the Luma event it
 * registers for (form_entry_luma).
 */
const US_FREEZE_MARCH = {
  organisation: ALLIANCE_ORGANISATION,
  name: "March to Freeze AI",
  path: "/",
  lumaUrl: null,
  form: "march-freeze",
  route: null,
  image: `${ALLIANCE_IMAGES}/hero/hero-march.jpg`,
  signup: {
    // A ZIP code, which it needn't have, and one tick under the phone
    // number, for texts alone, as the US asks none before an email.
    asks: { postcode: "optional", consent: "texts" },
    guard: "honeypot-and-turnstile",
    // Its box is a yes to texts alone.
    bulkNotice: null,
    goal: null,
  },
  record: null,
} as const satisfies Partial<MarchEntry>;

/**
 * Every march, by when it is and whose: PauseAI UK's Marches Against AI
 * Extinction, and the March to Freeze AI in each city March to Freeze AI
 * runs it in, with what a US one's has unless it says otherwise, at the root
 * of March to Freeze AI's site.
 */
export const MARCHES = {
  "uk-2026-11": dated({
    organisation: PAUSEAI_UK_ORGANISATION,
    name: "March Against AI Extinction",
    path: "/demonstrations/march-against-ai-extinction-nov-26",
    lumaEventId: "evt-1HKCXSHaJqGO3Bg",
    lumaUrl: "https://luma.com/pauseai-nov26",
    form: "march-2026-11",
    startAt: "2026-11-21T12:00:00Z",
    endAt: "2026-11-21T15:00:00Z",
    timeZone: "Europe/London",
    route: {
      start: { name: "All Souls' Place", area: "London W1B 3DA", postcode: "W1B 3DA" },
      end: { name: "Downing Street", area: "London SW1A 2AA", postcode: "SW1A 2AA" },
    },
    city: "Central London",
    country: "GB",
    // The Luma event's cover photo.
    image: "/pauseai-uk/images/march-nov-26/luma-cover.webp",
    signup: null,
    record: {
      photo: "/pauseai-uk/images/march-nov-26/march-photo.jpg",
      title: ["March Against", "AI Extinction"],
      lede: "What. A. Day.",
      said: [
        "Over 1,000 people marched against AI extinction, right through the heart of London.",
        "If you made a sign, brought a friend or gave up your Saturday to help run the march, thank you. 🧡",
      ],
      turnout: "1,300",
      film: {
        src: "/pauseai-uk/videos/march-against-ai-extinction-nov-26.mp4",
        poster: "/pauseai-uk/images/march-nov-26/film-poster.jpg",
        label: "Film of the March Against AI Extinction, 21 November 2026",
      },
    },
  }),
  "uk-2027-04": dated({
    organisation: PAUSEAI_UK_ORGANISATION,
    name: "March to Freeze AI",
    path: MARCH_PATH,
    lumaEventId: "evt-KUmBRhl5Kha9DKj",
    lumaUrl: "https://luma.com/pauseai-march-27",
    form: "march-freeze",
    startAt: "2027-03-13T12:00:00Z",
    endAt: "2027-03-13T15:00:00Z",
    timeZone: "Europe/London",
    route: null,
    city: "London",
    country: "GB",
    // The sign-up's hero photo.
    image: "/pauseai-uk/images/march-signup/hero-march.jpg",
    signup: {
      asks: marchFormAsks,
      guard: "honeypot",
      bulkNotice: "march-freeze",
      goal: "5,000",
    },
    record: null,
  }),
  "freeze-2027-02": dated({
    ...US_FREEZE_MARCH,
    lumaEventId: "evt-bIbpR6iCtyjwORE",
    startAt: "2027-03-13T20:00:00Z",
    endAt: "2027-03-13T23:00:00Z",
    timeZone: "America/Los_Angeles",
    city: "San Francisco",
    country: "US",
  }),
  "freeze-new-york": dated({
    ...US_FREEZE_MARCH,
    lumaEventId: "evt-ADJ9BD4zE6hpLZs",
    startAt: "2027-03-13T17:00:00Z",
    endAt: "2027-03-13T20:00:00Z",
    timeZone: "America/New_York",
    city: "New York",
    country: "US",
  }),
  "freeze-oslo": dated({
    ...US_FREEZE_MARCH,
    lumaEventId: "evt-HZj5wbZc1USncJM",
    startAt: "2027-03-13T11:00:00Z",
    endAt: "2027-03-13T14:00:00Z",
    timeZone: "Europe/Oslo",
    city: "Oslo",
    country: "NO",
    // No ZIP code, which is for the US alone.
    signup: { ...US_FREEZE_MARCH.signup, asks: ABROAD_ASKS },
  }),
  "freeze-berlin": dated({
    ...US_FREEZE_MARCH,
    lumaEventId: "evt-jxwXfhyXDORjgnA",
    startAt: "2027-03-13T11:00:00Z",
    endAt: "2027-03-13T14:00:00Z",
    timeZone: "Europe/Berlin",
    city: "Berlin",
    country: "DE",
    signup: { ...US_FREEZE_MARCH.signup, asks: ABROAD_ASKS },
  }),
  "freeze-munich": dated({
    ...US_FREEZE_MARCH,
    lumaEventId: "evt-VRrJvQJGZCmR2lx",
    startAt: "2027-03-13T11:00:00Z",
    endAt: "2027-03-13T14:00:00Z",
    timeZone: "Europe/Berlin",
    city: "Munich",
    country: "DE",
    signup: { ...US_FREEZE_MARCH.signup, asks: ABROAD_ASKS },
  }),
  "freeze-canberra": dated({
    ...US_FREEZE_MARCH,
    lumaEventId: "evt-WDA6t60FDVsOmMy",
    startAt: "2027-03-13T00:00:00Z",
    endAt: "2027-03-13T00:45:00Z",
    timeZone: "Australia/Sydney",
    city: "Canberra",
    country: "AU",
    signup: { ...US_FREEZE_MARCH.signup, asks: ABROAD_ASKS },
  }),
} satisfies Record<string, March>;

export type MarchId = keyof typeof MARCHES;

/** The marches still to come, whose forms sign people up. */
export type SigningUpMarchId = {
  [Id in MarchId]: (typeof MARCHES)[Id]["signup"] extends null ? never : Id;
}[MarchId];

/** A march that's over, with its record. */
export type PastMarch = March & { record: MarchRecord };

/** The march whose Luma event is `eventId`; undefined for any other event. */
export function marchOfEvent(eventId: string): March | undefined {
  return Object.values<March>(MARCHES).find((one) => one.lumaEventId === eventId);
}
