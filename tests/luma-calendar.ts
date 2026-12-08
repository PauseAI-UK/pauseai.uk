// Events, guests and contacts on the fake Luma calendar, as a test puts them there
// (lib/server/fixtures/flow-luma.ts) for the Luma import to copy: a
// storyboard flow's through importFromLuma in storyboard/supporter-steps.ts,
// a Vitest test's through importFromLuma in database.ts.
import type { FlowLumaContact, FlowLumaEvent, FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";

/** The Luma user of someone's `email`, as one made up for them has. */
const lumaUserOf = (email: string) => `usr-${email.split("@")[0].replaceAll(/[^a-z0-9]/g, "-")}`;

/**
 * A guest of `eventId` on Luma, registered by `person` at `at`, waiting for
 * approval if `pending`. `person.user` is their Luma user when they're one
 * of the fixture's; else one is made from their address.
 */
export function lumaGuest(
  eventId: string,
  person: { name: string; email: string; user?: string },
  at: string,
  pending = false,
): FlowLumaGuest {
  const user = person.user ?? lumaUserOf(person.email);
  return {
    id: `gst-${eventId}-${user}`,
    user_id: user,
    user_email: person.email,
    user_name: person.name,
    approval_status: pending ? "pending_approval" : "approved",
    registered_at: at,
  };
}

/**
 * `person` as a contact of our Luma calendar, following it since `since`.
 * `person.user` is their Luma user, as lumaGuest's is.
 */
export function lumaContact(person: { name: string; email: string; user?: string }, since: string): FlowLumaContact {
  const user = person.user ?? lumaUserOf(person.email);
  return { id: `ctc-${user}`, user_id: user, email: person.email, name: person.name, created_at: since };
}

/**
 * An event on our Luma calendar, as a test puts one there: public, taking
 * anyone who registers, held where `place` says or else online, with no tags
 * and no guests unless `more` gives them.
 */
export function lumaEvent(
  id: string,
  name: string,
  at: string,
  place: FlowLumaEvent["geo_address_json"],
  more: Partial<FlowLumaEvent> = {},
): FlowLumaEvent {
  return {
    id,
    name,
    url: `https://luma.com/${id.replace(/^evt-/, "")}`,
    start_at: at,
    created_at: "2026-09-01T10:00:00Z",
    visibility: "public",
    require_approval: false,
    location_type: place ? "offline" : "online",
    geo_address_json: place,
    tags: [],
    guests: [],
    ...more,
  };
}
