import "server-only";
import { staffStart } from "@/lib/staff-time";
import { query } from "@/lib/server/db.server";
import { notify } from "@/lib/email/notify.server";
import { defineKind, ended, type OpenNotification } from "@/lib/notifications/records.server";
import type { UnclearEvent } from "./tagging.server";
import { eventsCopy } from "./copy";
import { eventEmailsCopy } from "./sent-copy";

// An event of ours the Luma import couldn't tell how to tag, as a
// notification about it, for someone to tag on Luma. Open until it has
// tags, has passed, or is gone from the calendar.

/** An event on Luma: its name, when, where, address and tags. Null once it's passed or gone from the calendar. */
async function lumaEvent({ lumaEventId }: OpenNotification) {
  const [event] = await query<{
    id: string;
    name: string;
    startAt: Date;
    timeZone: string | null;
    city: string | null;
    url: string;
    tags: string[];
  }>(
    `SELECT id, name, start_at AS "startAt", time_zone AS "timeZone", city, 'https://luma.com/' || url AS url, tags FROM luma_events
     WHERE id = $1 AND start_at > now() AND removed_at IS NULL`,
    [lumaEventId],
  );
  return event;
}

const words = eventEmailsCopy.untagged;

/** An event to tag: its name, when and where, and links to it on Luma and to its manage page there, where it's tagged. */
export const eventUntagged = defineKind({
  kind: "event-untagged",
  look: lumaEvent,
  words: (event, _facts, organisation) =>
    event.tags.length > 0
      ? null
      : {
          title: words.title(event.name),
          detail: words.detail,
          action: words.action,
          href: `https://luma.com/event/manage/${event.id}`,
          extra: [
            event.name,
            staffStart(event.startAt, organisation, event.timeZone),
            event.city ?? eventsCopy.events.online,
            words.page(event.url),
          ],
        },
  /** Ends each tagged, passed, or gone from the calendar. */
  async sweep(open) {
    for (const notification of open) {
      const event = await lumaEvent(notification);
      if (!event || event.tags.length > 0) await ended("event-untagged", { lumaEvent: notification.lumaEventId! });
    }
  },
});

/** Opens a notification for each event the import couldn't tell how to tag. */
export async function notifyUntagged(events: UnclearEvent[]): Promise<void> {
  for (const { id } of events) await notify(eventUntagged, { lumaEvent: id }, {});
}
