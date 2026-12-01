import "server-only";
import { config } from "@/lib/server/config.server";
import { tagsForEvent, type EventToTag } from "./tags";
import { query, type Queryable } from "@/lib/server/db.server";
import { orFallback } from "@/lib/server/outside-services/fallback.server";
import { applyEventTag, listEventTags } from "@/lib/server/outside-services/luma-calendar.server";
import { eventProblems } from "./sent-copy";
import { publicText } from "@/lib/problems";

// Tags our upcoming events on Luma, during the Luma import. Each event is
// settled once: tagged if it's clear which of the calendar's tags it should
// have (lib/events/tags.ts), or else staff are asked to (tag-notifications.server.ts), so a tag
// someone later takes off stays off. Nothing makes a new tag.

/** The most events a run settles: it has little time, and the next run does the rest. */
const EVENTS_PER_RUN = 10;

/** An event left for a person to tag, by its ID on Luma. */
export type UnclearEvent = { id: string };

export type EventTagging = { tagged: number; requests: number; unclear: UnclearEvent[] };

/** Whether this build may change the real calendar: not a preview's or a local one, which hold a copy of its events. */
function mayTag(): boolean {
  return config.production || config.fixtures;
}

/**
 * Settles our upcoming events with no tags, soonest first: applies each one's
 * tags on Luma and keeps them, or notes it as unclear, for notifyUntagged()
 * once the run's transaction is done. Applying twice does no harm, so an event
 * Luma refuses, or a run rolled back, is tried again by the next run. One that
 * hasn't been read since we began keeping how it's held waits for its next read.
 */
export async function tagUpcomingEvents(db?: Queryable): Promise<EventTagging> {
  const done: EventTagging = { tagged: 0, requests: 0, unclear: [] };
  if (!mayTag()) return done;
  const events = await query<EventToTag & UnclearEvent>(
    `SELECT id, name, start_at AS "startAt", city, region, location_type AS "locationType", url FROM luma_events
     WHERE access = 'manage' AND removed_at IS NULL AND start_at > now() AND tags = '{}'
       AND tags_checked_at IS NULL AND location_type IS NOT NULL
     ORDER BY start_at, id LIMIT $1`,
    [EVENTS_PER_RUN],
    db,
  );
  if (!events.length) return done;
  const calendarTags = await orFallback(eventProblems.lumaTagsUnread(), undefined, () => listEventTags());
  if (!calendarTags) return done;
  done.requests++;
  for (const event of events) {
    const tags = tagsForEvent(event, calendarTags);
    if (tags === null) {
      done.unclear.push({ id: event.id });
    } else {
      const applied = await orFallback(
        eventProblems.lumaTagRefused({ event: publicText(event.name) }),
        false,
        async () => {
          for (const tag of tags) {
            done.requests++;
            await applyEventTag(tag, event.id);
          }
          return true;
        },
      );
      if (!applied) continue;
      done.tagged++;
    }
    await query("UPDATE luma_events SET tags = $2, tags_checked_at = now() WHERE id = $1", [event.id, tags ?? []], db);
  }
  return done;
}

/** Where staff manage the PauseAI UK calendar on Luma, its events' tags among them. */
export const LUMA_CALENDAR_MANAGE_URL = "https://luma.com/calendar/manage/cal-Z327EhtiFdHuVie";
