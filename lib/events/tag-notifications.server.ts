import "server-only";
import { staffStart } from "@/lib/staff-time";
import { lumaEvent } from "@/lib/email/notification-lookups.server";
import { defineKind, ended, notify } from "@/lib/email/notify.server";
import type { UnclearEvent } from "./tagging.server";
import { lumaManagePage } from "@/lib/organisations";
import { eventsCopy } from "./copy";
import { eventEmailsCopy } from "./sent-copy";

// An event of ours the Luma import couldn't tell how to tag, as a
// notification about it, for someone to tag on Luma. Open until it has
// tags, has passed, or is gone from the calendar.

const words = eventEmailsCopy.untagged;

/** An event to tag: its name, when and where, and links to it on Luma and to the calendar, where it's tagged. */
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
          href: lumaManagePage(organisation),
          extra: [
            event.name,
            staffStart(event.startAt, organisation),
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
  for (const { id } of events) await notify(eventUntagged, { lumaEvent: id }, {}, undefined);
}
