import "server-only";
import { cache } from "react";
import { query } from "@/lib/server/db.server";
import { GUEST_STATUSES, type GuestStatus } from "./guests";
import { listEvents, withoutEmails, type StaffEvent } from "./staff-events-list.server";
import { questionKept, type AnswerKept } from "@/lib/server/outside-services/luma-guests.server";

// One of our events, for its staff page: the event as the events list has it,
// the questions it asks those who register, and the guests on its Luma guest
// list, as the Luma import has them. A guest Luma no longer lists is left
// out: they aren't coming.

/** A question the event asks on Luma, as Luma labels it, and what the site keeps of its answers, if anything. */
export type EventQuestion = { label: string; kept: AnswerKept | null };

/** One guest of an event, as Luma lists them. */
export type Guest = {
  id: string;
  /** Their name on Luma, empty if Luma has none. */
  name: string;
  /** Their email on Luma. */
  email: string;
  /** Their supporter, once linked. */
  supporterId: number | null;
  status: GuestStatus;
  registeredAt: Date;
  /** When the import last saw their registration change, such as off the waitlist. */
  changedAt: Date;
  /** Their answers to the event's postcode, address and phone questions on Luma, where it asked and they answered. */
  postcode: string | null;
  addressFirstLine: string | null;
  phone: string | null;
  /** The utm_source of the link they came to the event's Luma page by. */
  cameFrom: string | null;
};

/** How many of an event's guests have each status, in GUEST_STATUSES' order. */
export type GuestCount = { status: GuestStatus; n: number };

/**
 * An event's page: the event, the questions it asks, none if the import
 * hasn't read them, and for staff who see supporters its guests and how
 * many have each status, or null for those who don't.
 */
export type EventPage = {
  event: StaffEvent;
  questions: EventQuestion[];
  guests: Guest[] | null;
  counts: GuestCount[] | null;
};

/**
 * One of our events by its Luma ID, with its hosts and guests for staff who
 * see supporters (`people`); undefined for one not ours or not known. Its
 * guests are in GUEST_STATUSES' order, then by name, those with none last.
 */
export const eventPage = cache(async function eventPage(id: string, people: boolean): Promise<EventPage | undefined> {
  const [found] = await listEvents([id], people);
  if (!found) return undefined;
  const event = withoutEmails(found);
  const questions = await questionsOf(id);
  if (!people) return { event, questions, guests: null, counts: null };
  const guests = await guestsOf(id);
  const counts = GUEST_STATUSES.map((status) => ({
    status,
    n: guests.filter((guest) => guest.status === status).length,
  }));
  return { event, questions, guests, counts };
});

/** The questions event `id` asks, in Luma's order, each with what the site keeps of its answers. */
async function questionsOf(id: string): Promise<EventQuestion[]> {
  const [{ questions }] = await query<{ questions: string[] }>(
    "SELECT coalesce(questions, '{}') AS questions FROM luma_events WHERE id = $1",
    [id],
  );
  return questions.map((label) => ({ label, kept: questionKept(label) }));
}

/** The guests Luma lists for event `id`. */
async function guestsOf(id: string): Promise<Guest[]> {
  return query<Guest>(
    `SELECT g.id, p.name, p.email,
       (SELECT min(k.supporter_id)::int FROM supporter_links k WHERE k.luma_user_id = g.user_id) AS "supporterId",
       g.approval_status AS status, g.registered_at AS "registeredAt", g.changed_at AS "changedAt",
       g.postcode, g.address_first_line AS "addressFirstLine", g.phone, g.utm_source AS "cameFrom"
     FROM luma_guests g JOIN luma_people p ON p.user_id = g.user_id
     WHERE g.event_id = $1 AND g.removed_at IS NULL
     ORDER BY array_position($2::text[], g.approval_status), p.name = '', lower(p.name) COLLATE english, p.email`,
    [id, GUEST_STATUSES],
  );
}
