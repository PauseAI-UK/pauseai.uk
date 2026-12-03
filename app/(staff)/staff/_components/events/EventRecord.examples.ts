import type { EventQuestion, Guest, GuestCount } from "@/lib/events/event-page.server";
import { GUEST_STATUSES } from "@/lib/events/guests";

// Example guests of an event for its page's gallery entries and browser
// tests: one of each status on Luma, one linked to their supporter, one
// with no name on Luma, and only some with a postcode, the first line of an
// address, a phone or the link they came by; and an event's questions.

const guest = (id: string, more: Partial<Guest>): Guest => ({
  id,
  name: "Jane Smith",
  email: "jane.smith@example.com",
  supporterId: null,
  status: "approved",
  registeredAt: new Date("2026-10-20T09:00:00.000Z"),
  changedAt: new Date("2026-10-20T09:00:00.000Z"),
  postcode: null,
  addressFirstLine: null,
  phone: null,
  cameFrom: null,
  ...more,
});

export const exampleGuests: Guest[] = [
  guest("gst-jane", {
    supporterId: 12,
    postcode: "SW1A 1AA",
    addressFirstLine: "1 High Street",
    phone: "+447700900123",
    cameFrom: "newsletter",
  }),
  guest("gst-john", { name: "John Smith", email: "john.smith@example.com", postcode: "M1 1AE" }),
  guest("gst-no-name", {
    name: "",
    email: "no.name@example.com",
    status: "pending_approval",
    registeredAt: new Date("2026-10-30T18:00:00.000Z"),
    changedAt: new Date("2026-10-30T18:00:00.000Z"),
  }),
  guest("gst-ann", {
    name: "Ann Lee",
    email: "ann.lee@example.com",
    supporterId: 14,
    status: "waitlist",
    registeredAt: new Date("2026-10-25T12:00:00.000Z"),
    changedAt: new Date("2026-10-28T12:00:00.000Z"),
  }),
  guest("gst-sam", { name: "Sam Jones", email: "sam.jones@example.com", status: "declined", cameFrom: "brixton" }),
];

/** Guests who answered no questions and came by no tagged link: no postcode, address, phone or Came from. */
export const exampleGuestsAnsweringNothing: Guest[] = exampleGuests.map((one) => ({
  ...one,
  postcode: null,
  addressFirstLine: null,
  phone: null,
  cameFrom: null,
}));

/** How many of `guests` have each status, as eventPage counts them. */
export function exampleCounts(guests: Guest[]): GuestCount[] {
  return GUEST_STATUSES.map((status) => ({ status, n: guests.filter((one) => one.status === status).length }));
}

/** A lobbying day's questions: the two whose answers the site keeps, and one whose answers stay on Luma. */
export const exampleQuestions: EventQuestion[] = [
  { label: "What's your postcode?", kept: "postcode" },
  { label: "First line of your address", kept: "addressFirstLine" },
  { label: "Have you met your MP before?", kept: null },
];
