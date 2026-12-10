// PauseCon UK 2027's nights form: its nights, and checking what it
// sends (app/api/pausecon-uk-2027/nights/route.ts). The checks run on
// the server, where they count: the route can be posted to directly. What
// passes is kept by the shared code for beds (./beds.server.ts).
import { pauseConNightsCopy as copy } from "@/lib/content/pauseai-uk/pausecon-nights";
import { pauseConSignupCopy } from "@/lib/content/pauseai-uk/pausecon-signup";
import type { Refused, RefusedFields } from "@/lib/form-result";
import { localeOf, type Organisation } from "@/lib/organisations";
import { nightDate } from "./conferences";
import type { SignupAnswer } from "./signups";

/** A night the form offers, as yyyy-mm-dd, with its words: its day and date, and the organisers' note on it, if any. */
export type OfferedNight = { night: string; day: string; note: string | null };

/**
 * The nights the conference offers, as the form words them, the
 * organisation's country's way: "Friday 26 February", the first with the note for those arriving the night before
 * its first day, the last with the note on how few places it has; a night
 * alone has neither.
 */
export function offeredNights(nights: string[], organisation: Organisation): OfferedNight[] {
  return nights.map((night, i) => {
    const day = nightDate(night).toLocaleDateString(localeOf(organisation), {
      weekday: "long",
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
    const note =
      nights.length > 1 && i === 0 ? copy.nights.first : i === nights.length - 1 && i > 0 ? copy.nights.last : null;
    return { night, day, note };
  });
}

/** What a link opens, as the page shows it: the nights on offer; or that it's been used, or is no one's. */
export type NightsOpened = { offered: OfferedNight[] } | "sent" | "broken";

/** What can be wrong with each answer: the form says each in its own words. */
export type NightsFieldsWrong = {
  emergency: "missing" | "check";
  nights: "missing";
  together: "long";
  access: "long";
  confirm: "missing";
};

/** Answers the form can't take, with what's wrong with each. */
export type NightsInvalid = RefusedFields<"invalid", NightsFieldsWrong>;

/** What sending the form came to, as the route answers it. */
export type NightsResult =
  | { ok: true }
  | NightsInvalid
  /** The link is no one's, or their bed isn't approved now. */
  | Refused<"gone">
  /** They've sent their nights already. */
  | Refused<"sent">;

/** Longer than any name and number together. */
const MAX_SHORT_LENGTH = 200;
/** Room for a few paragraphs. */
const MAX_LONG_LENGTH = 3000;
/** Control characters, which a line of text never has. */
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
/** Those a few paragraphs never have: every one but a tab and the ends of lines. */
const CONTROL_CHARS_BUT_LINES = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

const text = (input: unknown) => (typeof input === "string" ? input.trim() : "");

/** Whether a line can't be kept: too long, or not text a person typed. */
const lineWrong = (value: string) => value.length > MAX_SHORT_LENGTH || CONTROL_CHARS.test(value);

/** Whether a few paragraphs can't be kept: the same. */
const longWrong = (value: string) => value.length > MAX_LONG_LENGTH || CONTROL_CHARS_BUT_LINES.test(value);

/**
 * Checks what the form sent, for a conference offering `offered`, its
 * nights as yyyy-mm-dd. Answers that it can take are given as their
 * nights, any of those offered, in order, and each answer the site only
 * shows beside its question as the form words it, the box everyone ticks
 * among them.
 */
export function checkPauseConNights(
  input: unknown,
  offered: string[],
): { ok: true; nights: string[]; answers: SignupAnswer[] } | NightsInvalid {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const ticked: unknown[] = Array.isArray(raw.nights) ? raw.nights : [];
  const nights = offered.filter((night) => ticked.includes(night));
  const [emergency, together, access] = [text(raw.emergency), text(raw.together), text(raw.access)];
  const fields = Object.fromEntries(
    Object.entries({
      emergency: !emergency ? "missing" : lineWrong(emergency) && "check",
      nights: nights.length === 0 && "missing",
      together: lineWrong(together) && "long",
      access: longWrong(access) && "long",
      confirm: raw.confirm !== true && "missing",
    }).filter(([, wrong]) => wrong),
  ) as NightsInvalid["fields"];
  if (Object.keys(fields).length > 0) return { ok: false, reason: "invalid", fields };
  return {
    ok: true,
    nights,
    answers: [
      { question: copy.emergency.label, answer: emergency },
      ...(together ? [{ question: copy.together.label, answer: together }] : []),
      ...(access ? [{ question: copy.access.label, answer: access }] : []),
      { question: copy.confirm.label, answer: pauseConSignupCopy.events.yes, fixed: true as const },
    ],
  };
}
