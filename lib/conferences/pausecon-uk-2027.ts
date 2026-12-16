// PauseCon UK 2027's sign-up form: its days, and checking what it
// sends (app/api/pausecon-uk-2027/sign-up/route.ts). The checks run on
// the server, where they count: the route can be posted to directly. What
// passes is handed to the shared code every conference's form calls
// (./signups.server.ts).
import type { Country, Organisation } from "@/lib/organisations";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import type { SpamReason } from "@/lib/content/spam-check";
import { emailWrong, lineWrong, nameWrong } from "@/lib/form-fields";
import type { Refused, RefusedFields } from "@/lib/form-result";
import { phoneNumber } from "@/lib/phone";
import { displayPostcode } from "@/lib/postcodes";
import { conferencePath } from "./conferences";
import { eventsByDay, type ConferenceCode } from "./conference-days";
import type { NewSignup, SignupAnswer, SignupDayStatus, SignupEvent } from "./signups";

/** The conference's identifier on the staff site, which staff give it as they make it, and its form's name. */
export const PAUSECON_SLUG = "pausecon-uk-2027";

/** Its public page, and its form's. */
export const PAUSECON_PATH = conferencePath({ slug: PAUSECON_SLUG });
export const PAUSECON_SIGN_UP_PATH = "/pausecon-uk-2027/sign-up";

/** The form's days, in the order their events start: the panel is Sunday's evening, and the lobby Tuesday. */
export const PAUSECON_DAYS = ["saturday", "sunday", "panel", "monday", "lobby"] as const;
export type PauseConDay = (typeof PAUSECON_DAYS)[number];

/**
 * The campaign whose letter asks an MP to meet their constituents at the
 * lobby. Staff make it on the staff site; until they have, the page after
 * signing up has no button to it.
 */
export const PAUSECON_LOBBY_CAMPAIGN = "parliament-lobby-mar-2027";

/**
 * The conference's code (CONFERENCE_CODE): its form; each day's event, the
 * one that starts on it by PauseAI UK's clock, London's, Sunday's two told apart by the panel's
 * being in the evening; its nights form; and when the form stops offering
 * accommodation, the end of Friday 12 February 2027 in London, which is on
 * GMT then. From that moment the form says it's too late to book, and every
 * sign-up says No to a bed. The events stay open.
 */
export const PAUSECON_CODE = {
  form: "pausecon-london-2027",
  days: [
    { key: "saturday", on: "2027-02-27", from: "00:00", before: "24:00" },
    { key: "sunday", on: "2027-02-28", from: "00:00", before: "17:00" },
    { key: "panel", on: "2027-02-28", from: "17:00", before: "24:00" },
    { key: "monday", on: "2027-03-01", from: "00:00", before: "24:00" },
    { key: "lobby", on: "2027-03-02", from: "00:00", before: "24:00" },
  ],
  nightsForm: true,
  bedsClose: "2027-02-13T00:00:00Z",
} as const satisfies ConferenceCode<PauseConDay>;

export const PAUSECON_FORM = PAUSECON_CODE.form;

/** Whether the lobby, the end of Tuesday 2 March 2027 in London, which is on GMT then, is still to come `at` a moment. */
export const pauseConLobbyAhead = (at: Date) => at < new Date("2027-03-03T00:00:00Z");

/** Whether the form still offers accommodation `at` a moment. */
export const pauseConBedsOpen = (at: Date) => at < new Date(PAUSECON_CODE.bedsClose);

/** Each day's event, from the conference's events, by `organisation`'s clock (eventsByDay): undefined unless each day has one. */
export function pauseConEvents(
  events: SignupEvent[],
  organisation: Organisation,
): Record<PauseConDay, SignupEvent> | undefined {
  return eventsByDay(PAUSECON_CODE, events, organisation);
}

/** What can be wrong with each answer: the form says each in its own words. */
export type PauseConFieldsWrong = {
  days: "missing";
  bed: "missing" | "closed";
  uk: "missing";
  name: "missing" | "check";
  email: "missing" | "invalid";
  phone: "missing" | "invalid";
  postcode: "missing" | "check";
  address: "missing" | "check";
  access: "long";
  conduct: "missing";
  adult: "missing" | "under-18";
  involved: "missing" | "long";
  concerned: "missing" | "long";
  why: "missing" | "long";
  march: "missing";
};

/** A sign-up the form can't take, with what's wrong with each answer. */
export type PauseConInvalid = RefusedFields<"invalid", PauseConFieldsWrong>;

/** One day they ticked, with what became of it, and its page on Luma. */
export type PauseConDayResult = { day: PauseConDay; status: SignupDayStatus; url: string };

/**
 * What signing up came to, as the route answers it: each day they ticked,
 * whether they asked for a bed, whether anything of theirs waits for a
 * decision, and whether they're signed up for the march; or why not.
 */
export type PauseConSignupResult =
  | { ok: true; days: PauseConDayResult[]; bed: boolean; waiting: boolean; march: boolean }
  | PauseConInvalid
  /** Someone has signed up with the email already. */
  | Refused<"already">
  /** Staff haven't set the conference up yet. */
  | Refused<"not-open">
  | Refused<SpamReason>;

/** Longer than any real postcode, country, first line of an address or utm_source. */
const MAX_SHORT_LENGTH = 100;
/** Room for a few paragraphs. */
const MAX_LONG_LENGTH = 3000;
/** Those a few paragraphs never have: every one but a tab and the ends of lines. */
const CONTROL_CHARS_BUT_LINES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
/** A UK postcode as people type one, with or without its space. */
const UK_POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;

/** What's wrong with what was put for a postcode, if anything: it's a UK postcode. */
function postcodeWrong(value: string): "missing" | "check" | undefined {
  if (!value) return "missing";
  return UK_POSTCODE.test(value) ? undefined : "check";
}

const text = (input: unknown) => (typeof input === "string" ? input.trim() : "");

/** What's wrong with a short line of text that must be given, if anything. */
const shortWrong = (value: string) => lineWrong(value, MAX_SHORT_LENGTH);

/** Whether a few paragraphs are too long to keep, or aren't text a person typed. */
const tooLong = (value: string) => value.length > MAX_LONG_LENGTH || CONTROL_CHARS_BUT_LINES.test(value);

/** What's wrong with a few paragraphs that must be given, if anything. */
function answerWrong(value: string): "missing" | "long" | undefined {
  if (!value) return "missing";
  return tooLong(value) ? "long" : undefined;
}

/** Leaves out the fields with nothing wrong. */
function wrongOnly(fields: { [Field in keyof PauseConFieldsWrong]?: PauseConFieldsWrong[Field] | undefined | false }) {
  return Object.fromEntries(Object.entries(fields).filter(([, wrong]) => wrong)) as PauseConInvalid["fields"];
}

/**
 * Checks what the form sent, for `events`, each day's event. A sign-up it
 * can take is given as the shared code takes one: the events ticked, and
 * each answer the site only shows beside its question as the form words
 * it. Someone who ticks the lobby is asked whether they live in the UK,
 * and one who does must give their postcode and the first line of their
 * address, which are kept for no one else. The questions about the
 * person are asked, and must be answered, only when they ask for a bed;
 * someone who says they're under 18 is refused while they ask for one.
 * Everyone says Yes or No to the march; Yes is given back as `march`, for
 * them to be signed up for it.
 * Once accommodation has closed (not `bedsOpen`), a bed asked for is
 * refused, as from a form opened before it closed. A phone number typed
 * with no country code is read as one of `country`'s, the organisation's.
 */
export function checkPauseConSignup(
  input: unknown,
  events: Record<PauseConDay, SignupEvent>,
  bedsOpen: boolean,
  country: Country,
): { ok: true; signup: NewSignup; march: boolean } | PauseConInvalid {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const ticked: unknown[] = Array.isArray(raw.days) ? raw.days : [];
  const days = PAUSECON_DAYS.filter((day) => ticked.includes(day));
  const bed = raw.bed === "yes" ? true : raw.bed === "no" ? false : undefined;
  const name = text(raw.name);
  const email = text(raw.email);
  const typedPhone = text(raw.phone);
  const phone = phoneNumber(typedPhone, country);
  const where = text(raw.postcode);
  const address = text(raw.address);
  const access = text(raw.access);
  const lobby = days.includes("lobby");
  // Whether they live in the UK, asked of those coming to the lobby: those who do have an MP to meet there.
  const uk = raw.uk === "yes" ? true : raw.uk === "no" ? false : undefined;
  const constituent = lobby && uk === true;
  // The questions about them: asked for a bed.
  const asked = bed === true;
  const march = raw.march === "yes" ? true : raw.march === "no" ? false : undefined;
  const [involved, concerned, why] = [text(raw.involved), text(raw.concerned), text(raw.why)];

  const fields = wrongOnly({
    days: days.length === 0 && "missing",
    bed: bed === undefined ? "missing" : bed && !bedsOpen && "closed",
    name: nameWrong(name),
    email: emailWrong(email),
    phone: !typedPhone ? "missing" : !phone && "invalid",
    uk: lobby && uk === undefined && "missing",
    ...(constituent && { postcode: postcodeWrong(where), address: shortWrong(address) }),
    access: tooLong(access) && "long",
    conduct: raw.conduct !== true && "missing",
    ...(asked && {
      adult: raw.adult === "no" ? "under-18" : raw.adult !== "yes" && "missing",
      involved: answerWrong(involved),
      concerned: answerWrong(concerned),
      why: answerWrong(why),
    }),
    march: march === undefined && "missing",
  });
  if (Object.keys(fields).length > 0 || bed === undefined || march === undefined)
    return { ok: false, reason: "invalid", fields };

  // Their postcode and address are asked of those coming to the lobby who live in the UK, and kept for no one
  // else, whatever was sent.
  const postcode = constituent ? displayPostcode(where) : null;
  const answers: SignupAnswer[] = [
    {
      question: `${copy.about.conduct.before}${copy.about.conduct.link}${copy.about.conduct.after}`,
      answer: copy.events.yes,
      fixed: true,
    },
    ...(lobby ? [{ question: copy.lobby.uk, answer: uk ? copy.events.yes : copy.events.no }] : []),
    ...(access ? [{ question: copy.about.access, answer: access }] : []),
    ...(asked
      ? [
          // The form refuses anyone under 18 a bed, the only reason it asks.
          { question: copy.more.adult, answer: copy.events.yes, fixed: true as const },
          { question: copy.more.involved, answer: involved },
          { question: copy.more.concerned, answer: concerned },
          { question: copy.more.why, answer: why },
        ]
      : []),
    {
      question: `${copy.march.before}${copy.march.link}${copy.march.after}`,
      answer: march ? copy.events.yes : copy.events.no,
    },
  ];
  const utmSource = text(raw.utmSource);
  return {
    ok: true,
    signup: {
      name,
      email,
      phone,
      postcode,
      addressFirstLine: constituent ? address : null,
      consent: raw.consent === true,
      utmSource: shortWrong(utmSource) ? null : utmSource,
      events: days.map((day) => events[day].id),
      bed,
      answers,
    },
    march,
  };
}
