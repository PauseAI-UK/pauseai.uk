import type { SignupAnswer } from "./signups";

// The people waiting for staff to decide something at a conference, as its
// page lists them (waiting.server.ts).

/**
 * A place someone waits for at one of a conference's events: their guest on
 * Luma, and the event, with when it starts; and the address they registered
 * on Luma with, which Luma emails when it's decided.
 */
export type WaitingPlace = { guest: string; event: string; eventName: string; startAt: Date; email: string };

/**
 * Someone waiting for staff: who they are, their supporter if the site has
 * linked them to one, and what they've done with us, as the supporters list
 * counts it (waitingFor); the places they wait for, each to approve or decline; whether
 * they wait for a bed; and their answers to the conference's form, none for
 * someone who registered on Luma without it.
 */
export type WaitingPerson = {
  /** Who they are, for the list's key: their supporter's ID, or their Luma user's for one with none. */
  key: string;
  supporter: number | null;
  name: string;
  /** When they first asked for something here, whether by the form or on Luma. */
  since: Date;
  events: number;
  letters: number;
  member: boolean;
  /** When the site first saw them and when they were last active, and the source it first saw them in, such as "luma" or a form's name. */
  firstSeen: Date | null;
  lastActive: Date | null;
  firstSource: string | null;
  /** How many notes staff have written on their supporter page. */
  notes: number;
  places: WaitingPlace[];
  bed: boolean;
  /** Whether they sent the conference's form. */
  signedUp: boolean;
  /** Their sign-up by the form, whose bed staff decide: null for someone who registered on Luma without it. */
  signup: number | null;
  answers: SignupAnswer[];
};

/** What staff decide of a place or a bed. */
export type PlaceDecision = "approved" | "declined";

/**
 * What staff just decided on the review, said at its top: whose, a place or
 * their bed, and which way.
 */
export type Decided = { name: string; what: "place" | "bed"; decision: PlaceDecision };

/**
 * A conference's review of places and beds, as its page shows it: everyone in the
 * queue, who asked first first; the person on show, and their place in it;
 * and who's before and after them, round from the last to the first, nobody
 * for one alone.
 */
export type PlaceReview = {
  queue: WaitingPerson[];
  person: WaitingPerson | null;
  position: number;
  previous: WaitingPerson | null;
  next: WaitingPerson | null;
};

/** The review of conference `slug`'s places, at the person whose key is `who`, or at the first. */
export function reviewHref(slug: string, who?: string): string {
  return `/staff/conferences/${slug}/review${who ? `?who=${encodeURIComponent(who)}` : ""}`;
}
