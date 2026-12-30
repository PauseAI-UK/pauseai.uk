import { staffHref } from "@/lib/staff-links";
import type { GuestStatus } from "@/lib/events/guests";
import type { SupporterSource } from "@/lib/supporters/supporters";
import type { SignupAnswer } from "./signups";

// The registrations waiting for staff to decide something at a conference, as its
// page lists them (waiting.server.ts).

/** A place someone waits for at one of a conference's events: their guest on Luma, and the event, with when it starts. */
export type WaitingPlace = { guest: string; event: string; eventName: string; startAt: Date };

/** A big event to come, and where someone stands for it on Luma: null for someone not registered. */
export type BigEventPlace = { event: string; eventName: string; startAt: Date; status: GuestStatus | null };

/**
 * A registration waiting for staff (lib/conferences/registrations.server.ts):
 * a sign-up by the conference's form, or a Luma user who registered without
 * it. Who they are, by its address, and their supporter if the site has
 * linked them to one, with what that supporter has done with us, as the
 * supporters list counts it (waitingFor); the places it waits for, each to
 * approve or decline; whether it waits for a bed; its answers to the
 * conference's form, none for a Luma user; and where it stands for each big
 * event to come that isn't the conference's own.
 */
export type WaitingPerson = {
  /** Which registration, for the list's key and the review's URL: `f` and its sign-up's ID, or `u` and its Luma user's. */
  key: string;
  supporter: number | null;
  name: string;
  /** Its address: the one the form gave, which the email deciding a bed goes to, or the Luma user's, which Luma emails. */
  email: string;
  /** When they first asked for something here: sent the form, or registered on Luma for a place they wait for. */
  since: Date;
  events: number;
  letters: number;
  member: boolean;
  /** When the site first saw them and when they were last active, and the source it first saw them in, such as "luma" or a form's name. */
  firstSeen: Date | null;
  lastActive: Date | null;
  firstSource: SupporterSource | null;
  /** How many notes staff have written on their supporter page. */
  notes: number;
  places: WaitingPlace[];
  bed: boolean;
  /** Its sign-up by the form, whose bed staff decide: null for a Luma user who registered without it. */
  signup: number | null;
  answers: SignupAnswer[];
  bigEvents: BigEventPlace[];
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

/** The review of conference `id`'s places, at the person whose key is `who`, or at the first. */
export function reviewHref(id: number, who?: string): string {
  return `${staffHref.reviewConference(id)}${who ? `?who=${encodeURIComponent(who)}` : ""}`;
}
