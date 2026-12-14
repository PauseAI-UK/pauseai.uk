import type { GuestStatus } from "@/lib/events/guests";
import type { Refused } from "@/lib/form-result";
import type { PhoneNumber } from "@/lib/phone";
import type { RegisteringStatus } from "@/lib/supporters/forms";
import type { SortColumns, SortSpec } from "@/lib/staff-sort";
import type { BedState } from "./conferences";

// Signing up for a conference: what a conference's own form hands the
// shared code that keeps a sign-up (./signups.server.ts), what it answers,
// and a sign-up as the staff pages show it. No database.

/** One of a conference's events, as its sign-up form needs it: `url` is its page on luma.com. */
export type SignupEvent = { id: string; name: string; url: string; startAt: Date; requireApproval: boolean };

/** A conference as its sign-up form needs it, with its events still on our calendar, soonest first. */
export type SignupConference = { id: number; slug: string; name: string; events: SignupEvent[] };

/** An answer to a question the site only shows, beside the question as the person saw it. */
export type SignupAnswer = {
  question: string;
  answer: string;
  /** For an answer everyone the form takes gives, such as a box it won't send without: kept, but telling staff nothing. */
  fixed?: true;
};

/** An answer as kept: with the form it was on, and when that form was sent. */
export type KeptAnswer = SignupAnswer & { form: "signup" | "accommodation"; at: string };

/** What a conference's form gives to sign someone up. */
export type NewSignup = {
  name: string;
  email: string;
  phone: PhoneNumber | null;
  postcode: string | null;
  /** The first line of their address, for an event that asks it. */
  addressFirstLine: string | null;
  /** The box to hear from us. */
  consent: boolean;
  utmSource: string | null;
  /** The events they ticked, by Luma's IDs: any that aren't the conference's are left out. */
  events: string[];
  /** Whether they asked for a bed. */
  bed: boolean;
  answers: SignupAnswer[];
};

/**
 * What became of an event they ticked: registered on Luma, or waiting for
 * a host's approval there; not registered yet, as Luma failed, so the Luma
 * import tries again (retryRegistrations in lib/events/luma-import.server.ts);
 * or not registered, as Luma declined them, the site has no key for it, or
 * the import has stopped trying.
 */
export type SignupDayStatus = "registered" | "pending" | "retrying" | "not-registered";

/** One event they ticked, with what became of it. */
export type SignupDay = { event: string; status: SignupDayStatus };

/**
 * What signing up came to: each event they ticked, soonest first, and
 * whether they asked for something staff decide, a bed or a place that
 * needs approval. Refused for someone who has signed up for the conference
 * already, by their email.
 */
export type SignupResult = { ok: true; days: SignupDay[]; waiting: boolean } | Refused<"already">;

/**
 * Where a guest stands for one of a conference's events: as Luma has them,
 * or, before the import has copied a new sign-up's registration, what the
 * form asked of Luma and whether Luma took them.
 */
export type SignupEventStatus = { from: "luma"; status: GuestStatus } | { from: "form"; status: SignupDayStatus };

/**
 * A registration on its conference's staff page
 * (lib/conferences/registrations.server.ts), a sign-up by its form or a
 * Luma user who registered without it: which, as the review of places keys
 * them; their supporter's ID, for the link to their page, none for someone
 * the site hasn't linked to one; their name and address, and when they
 * signed up; where they stand for each event; and, for a sign-up, its bed
 * and nights.
 */
export type ConferenceSignup = {
  key: string;
  supporter: number | null;
  /** The sign-up by the form, by its ID; null for a Luma user who registered without it. */
  signup: number | null;
  name: string;
  email: string;
  at: Date;
  /** Where they stand for each of the conference's events they ticked or are registered for, by the event's ID. */
  events: Record<string, SignupEventStatus>;
  bed: BedState | null;
  /** The nights they chose, yyyy-mm-dd, in order; null until they send them. */
  nights: string[] | null;
};

/**
 * A sign-up as the download of a conference's has it: with the phone
 * number they gave its form, and their answers to its forms but those
 * everyone gives (SignupAnswer's `fixed`), each beside its question; none
 * of these for a Luma user who registered without it.
 */
export type SignupToDownload = ConferenceSignup & {
  phone: string | null;
  answers: SignupAnswer[];
};

/** The columns a conference's sign-ups sort by, each with the direction a first click gives: newest first unless one is chosen. */
export const SIGNUP_SORTS = { name: "asc", at: "desc" } as const satisfies SortColumns<string>;
export type SignupSort = keyof typeof SIGNUP_SORTS;

/** A page of a conference's sign-ups, on its staff page: the rows, how they're sorted, how many there are in all, and which page of them this is. */
export type SignupsPage = {
  signups: ConferenceSignup[];
  /** How many approved beds each night needs, from every sign-up, not just this page's, by night (yyyy-mm-dd); a night with none isn't there. */
  beds: Record<string, number>;
  /** How many sign-ups, of every page, have their bed approved, whether or not they've sent their nights. */
  approved: number;
  total: number;
  sort: SortSpec<SignupSort>;
  page: number;
  pages: number;
  pageSize: number;
};

/**
 * How a conference's sign-ups stand, for its page's band: how many have
 * signed up, by its form or on Luma, and how many wait for staff to decide
 * a bed.
 */
export type SignupCounts = { signedUp: number; beds: number };

/** One of a conference's events as a column of sign-ups: headed by when it starts, and named on hover. */
export type SignupColumn = Pick<SignupEvent, "id" | "name" | "startAt">;

/** A supporter's sign-up to a conference, on their page. */
export type SupporterSignup = {
  /** The conference, with its events, soonest first, each with its page on Luma. */
  conference: { id: number; slug: string; name: string; events: (SignupColumn & Pick<SignupEvent, "url">)[] };
  at: Date;
  /** Where they stand for each of its events they ticked or are registered for, by the event's ID. */
  events: Record<string, SignupEventStatus>;
  bed: BedState | null;
  nights: string[] | null;
};

/**
 * The pages on Luma of the events a supporter's sign-ups say where they
 * stand for, which is how their activity names an event, so their page
 * lists each event once.
 */
export function signupEventLinks(signups: SupporterSignup[]): string[] {
  return signups.flatMap(({ conference }) => conference.events.map((event) => event.url));
}

/**
 * What became of an event the form asked Luma to add them to, by what Luma
 * said, and for a failure, whether the Luma import is still trying again
 * (RETRY_REGISTERING_FOR).
 */
export function dayStatus(status: RegisteringStatus, requireApproval: boolean, stillTrying = true): SignupDayStatus {
  if (status === "failed") return stillTrying ? "retrying" : "not-registered";
  if (status !== "added") return "not-registered";
  return requireApproval ? "pending" : "registered";
}
