// Who owns one of an organisation's events when nobody on staff has chosen:
// the rules in its entry (EventSettings in lib/organisations.ts), until
// staff can set them. The first rule whose place the event is in, by its
// city or one of its Luma tags, gives its owner; an event no rule matches
// is the default owner's. The Luma import gives each upcoming event with no
// owner its owner by these (lib/events/staff-events.server.ts).
import type { EventSettings } from "@/lib/organisations";

/** An event's owner by the organisation's rules, from its city and Luma tags. */
export function ruleOwner(event: { city: string | null; tags: readonly string[] }, settings: EventSettings): string {
  const places = [event.city, ...event.tags].map((place) => place?.toLowerCase());
  const { default: fallback, byPlace } = settings.owners;
  return byPlace.find((rule) => places.includes(rule.place.toLowerCase()))?.owner ?? fallback;
}
