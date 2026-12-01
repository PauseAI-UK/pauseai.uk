import "server-only";
import { londonStart } from "@/lib/staff-time";
import { query } from "@/lib/server/db.server";
import { staffLink } from "@/lib/email/notifications.server";
import { ended, notify, type OpenKind } from "@/lib/email/notify.server";
import { LUMA_CALENDAR_MANAGE_URL } from "./tagging.server";
import { eventsCopy } from "./copy";

// An event of ours the Luma import couldn't tell how to tag, as a
// notification about it, for someone to tag on Luma. Open until it has
// tags, has passed, or is gone from the calendar.

/** The event, while it still waits to be tagged. */
async function untagged(id: string) {
  const [event] = await query<{ name: string; startAt: Date; city: string | null; url: string }>(
    `SELECT name, start_at AS "startAt", city, url FROM luma_events
     WHERE id = $1 AND tags = '{}' AND start_at > now() AND removed_at IS NULL`,
    [id],
  );
  return event;
}

/** An event to tag: its name, when and where, and links to it and the calendar on Luma. */
export const eventUntagged: OpenKind = {
  kind: "event-untagged",
  async message({ lumaEventId }, request) {
    const event = await untagged(lumaEventId!);
    if (!event) return null;
    const copy = eventsCopy.events.unclearTagEmail;
    return {
      subject: copy.subject(event.name),
      text: copy.body({
        name: event.name,
        when: londonStart(event.startAt),
        place: event.city ?? eventsCopy.events.online,
        url: event.url,
        calendar: LUMA_CALENDAR_MANAGE_URL,
        link: staffLink("/staff/events", request),
      }),
    };
  },
  async sweep(open) {
    for (const { lumaEventId } of open) {
      if (!(await untagged(lumaEventId!))) await ended("event-untagged", { lumaEvent: lumaEventId! });
    }
  },
  strip: () => ({ ...eventsCopy.events.untaggedStrip, href: LUMA_CALENDAR_MANAGE_URL }),
};

/** Opens a notification for each event the import couldn't tell how to tag, by its ID on Luma. */
export async function notifyUntagged(ids: string[]): Promise<void> {
  for (const id of ids) await notify(eventUntagged, { lumaEvent: id }, {}, undefined);
}
