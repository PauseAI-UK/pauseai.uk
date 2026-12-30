import { HttpResponse } from "msw";

// Luma's answers with every field the site reads, but for what a test says,
// for a test that answers in Luma's place. Its calendar's events and guests
// are in lib/server/fixtures/luma-shapes.ts, which the fake Luma uses too.

/**
 * The data an event's page on luma.com loads: `page` of the whole, `event`
 * of its event. An evening in London with no one going; with `event`
 * null, no event at all.
 */
export function lumaEventPage(page: object = {}, event: object | null = {}): Response {
  return HttpResponse.json({
    event: event
      ? {
          name: "Example",
          start_at: "2026-11-20T18:00:00.000Z",
          end_at: "2026-11-20T21:00:00.000Z",
          timezone: "Europe/London",
          ...event,
        }
      : undefined,
    guest_count: 0,
    featured_guests: [],
    ...page,
  });
}

/** Luma's answer to guests added to an event: all of them, but for the emails it `skipped`. */
export function lumaGuestsAdded(...skipped: string[]): Response {
  return HttpResponse.json({ skipped: skipped.map((email) => ({ email })) });
}
