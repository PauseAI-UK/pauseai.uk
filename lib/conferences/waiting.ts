import type { SignupAnswer } from "./signups";

// The people waiting for staff to decide something at a conference, as its
// page lists them (waiting.server.ts).

/** A place someone waits for at one of a conference's events: their guest on Luma, and the event. */
export type WaitingPlace = { guest: string; event: string; eventName: string };

/**
 * Someone waiting for staff: who they are, their supporter if the site has
 * linked them to one, and what they've done with us, as the supporters list
 * counts it; the places they wait for, each to approve or decline; whether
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
  places: WaitingPlace[];
  bed: boolean;
  /** Whether they sent the conference's form. */
  signedUp: boolean;
  answers: SignupAnswer[];
};

/** What staff decide of a place. */
export type PlaceDecision = "approved" | "declined";

/**
 * A conference's review of places, as its page shows it: the person on it,
 * their place in the queue of `total`, and who's after them.
 */
export type PlaceReview = { person: WaitingPerson | null; position: number; total: number; next: WaitingPerson | null };

/** The review of conference `slug`'s places, at the person whose key is `who`, or at the first. */
export function reviewHref(slug: string, who?: string): string {
  return `/staff/conferences/${slug}/review${who ? `?who=${encodeURIComponent(who)}` : ""}`;
}
