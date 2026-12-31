// Which of an organisation's Luma tags an upcoming event should have, from
// its name and where it is, for the Luma import to apply
// (lib/events/tagging.server.ts). Only a tag the calendar already has is
// ever given, and only when the event says clearly which: anything else is
// left for a person. What the tags mean is the organisation's
// (EventSettings in lib/organisations.ts).
import type { EventSettings } from "@/lib/organisations";

/** Whether a tag is a place, a local group's: not one of the tags `settings` names for something else. */
function isPlaceTag(tag: string, settings: EventSettings): boolean {
  return tag !== settings.onlineTag && tag !== settings.bigEventsTag && tag !== settings.marchesTag;
}

/** An event as Luma gives it, for telling which tags it should have. */
export type EventToTag = { name: string; city: string | null; region: string | null; locationType: string };

/** Whether `phrase` is in `text` as whole words, whatever the case. */
function says(text: string, phrase: string): boolean {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "iu").test(text);
}

/** Those of the calendar's place `tags` that `text` names, itself or by one of its words (`placeWords`). */
function placeTags(text: string, tags: readonly string[], placeWords: EventSettings["placeWords"]): string[] {
  return tags.filter((tag) => [tag, ...(placeWords[tag] ?? [])].some((place) => says(text, place)));
}

/** How an event is held: online, on a call or saying so in its name; in person; or, with nothing to go on, unknown. */
export function heldHow(event: Pick<EventToTag, "name" | "city" | "locationType">): "online" | "in-person" | "unknown" {
  if (event.city || event.locationType === "offline") return "in-person";
  if (event.locationType !== "unknown" || says(event.name, "online")) return "online";
  return "unknown";
}

/**
 * The tags an event should have, of the calendar's `tags`, or null when it
 * isn't clear. Its city, region and name must agree on at most one place tag.
 * An event in person needs that one; one online is tagged Online, with the
 * place tag of a local group's call if its name says.
 */
export function tagsForEvent(event: EventToTag, tags: readonly string[], settings: EventSettings): string[] | null {
  const places = tags.filter((tag) => isPlaceTag(tag, settings));
  const found = new Set(
    [event.name, event.city ?? "", event.region ?? ""].flatMap((text) => placeTags(text, places, settings.placeWords)),
  );
  const how = heldHow(event);
  const { onlineTag } = settings;
  if (found.size > 1 || how === "unknown") return null;
  if (how === "online") return onlineTag && tags.includes(onlineTag) ? [onlineTag, ...found] : null;
  return found.size === 1 ? [...found] : null;
}
