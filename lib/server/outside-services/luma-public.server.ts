import "server-only";
import { z } from "zod";
import { isAllowedEventImage } from "@/lib/event-image-hosts";
import type { EventGoing } from "@/lib/going";
import { orFallback } from "./fallback.server";
import { luma } from "./luma-api.server";
import { lumaProblems } from "@/lib/server/outside-services/luma-copy";

// An event as its page on luma.com shows anyone, from the data that page
// loads: what it's called, when it starts and ends, in which time zone, how many are going, and the few guests
// Luma features. Luma leaves out of those anyone who has hidden themselves
// from guest lists, which the official API, listing every guest, can't do.

/** An event's page on luma.com, as far as the site reads it. */
export type PublicEvent = {
  /** What it's called; null where Luma gives an empty name. */
  name: string | null;
  /** When it starts and ends, as ISO timestamps; null where Luma gives one that isn't a moment. */
  startAt: string | null;
  endAt: string | null;
  /** The zone its times are in, as the IANA database names it; null where Luma names none the clocks know. */
  timeZone: string | null;
  /** Null when Luma gives no count, so the page shows nothing rather than a misleading zero. */
  going: EventGoing | null;
};

/** The data an event's page on luma.com loads, as far as the site reads it. Luma doesn't document it. */
const EVENT_PAGE = z.object({
  event: z.object({
    name: z.string(),
    start_at: z.string(),
    end_at: z.string(),
    timezone: z.string(),
  }),
  /** None for an event whose hosts hide how many are going. */
  guest_count: z.number().nullish(),
  featured_guests: z.array(z.object({ name: z.string().nullable(), avatar_url: z.string().nullable() })),
});

/** How long Next keeps an event's page before asking Luma again, in seconds. */
const EVENT_REVALIDATE = 300;

/** The event's name, if it has anything in it. */
function named(value: string): string | null {
  return value.trim() || null;
}

/** The timestamp, if it reads as a moment. */
function timestamp(value: string): string | null {
  return !Number.isNaN(Date.parse(value)) ? value : null;
}

/** The time zone, if it's one of the IANA database's. */
function timeZone(value: string): string | null {
  return Intl.supportedValuesOf("timeZone").includes(value) ? value : null;
}

/** How many are going and who Luma features, a featured guest without a name left out. */
function going(data: z.infer<typeof EVENT_PAGE>): EventGoing | null {
  if (data.guest_count == null) return null;
  return {
    count: data.guest_count,
    guests: data.featured_guests.flatMap((guest) =>
      guest.name
        ? [
            {
              name: guest.name,
              avatar: guest.avatar_url && isAllowedEventImage(guest.avatar_url) ? guest.avatar_url : null,
            },
          ]
        : [],
    ),
  };
}

/**
 * An event as its page on luma.com shows it, cached for five minutes, so
 * however many visitors ask, Luma is asked about that often. Null,
 * reported, when Luma errs.
 */
export async function getPublicEvent(eventId: string): Promise<PublicEvent | null> {
  return orFallback(lumaProblems.lumaGuestsDown(), null, async () => {
    const res = await luma.ask(`https://api.lu.ma/event/get?${new URLSearchParams({ event_api_id: eventId })}`, {
      headers: { accept: "application/json" },
      next: { revalidate: EVENT_REVALIDATE },
    });
    const data = await luma.json(res, EVENT_PAGE, "/event/get");
    return {
      name: named(data.event.name),
      startAt: timestamp(data.event.start_at),
      endAt: timestamp(data.event.end_at),
      timeZone: timeZone(data.event.timezone),
      going: going(data),
    };
  });
}

/** How many are going to an event and who Luma features: null when Luma errs or gives no count. */
export async function getEventGoing(eventId: string): Promise<EventGoing | null> {
  return (await getPublicEvent(eventId))?.going ?? null;
}
