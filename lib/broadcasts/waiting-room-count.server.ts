import "server-only";
import { defineKind, ended, notify } from "@/lib/email/notify.server";
import { now } from "@/lib/now";
import { query } from "@/lib/server/db.server";
import { waitingRoomCopy } from "./waiting-room-copy";
import { WAITING_ROOM_PATH } from "./waiting-room";

// Which tab of the waiting room each person is on, and the notification
// that counts those in To check: apart from what the waiting room does
// (./waiting-room.server.ts), as the sending job sweeps the notification.

/** Their newest message's time, of person `w`. */
export const THEIRS_AT = "(SELECT max(m.at) FROM waiting_room_messages m WHERE m.person_id = w.id AND NOT m.ours)";

/**
 * Whether person `w` is let in, or stray, and waiting for staff: their
 * newest message came after our newest, as kept, and after they were let in
 * and last answered, as timed, as greatest() skips an answer there's none
 * of, and a stray number with neither waits.
 */
export const TO_ANSWER = `(w.state IN ('let-in', 'stray')
  AND (SELECT max(m.id) FROM waiting_room_messages m WHERE m.person_id = w.id AND NOT m.ours)
    > coalesce((SELECT max(m.id) FROM waiting_room_messages m WHERE m.person_id = w.id AND m.ours), 0)
  AND ${THEIRS_AT} > coalesce(greatest(w.decided_at, w.dealt_at), '-infinity'))`;

/** Whether person `w` is held and staff have answered them since their newest message, so it's their turn. */
export const WAITS_ON_THEM = `coalesce(w.state = 'held' AND w.dealt_at > ${THEIRS_AT}, false)`;

/**
 * Which tab person `w` is on: their state's, but someone held whom staff
 * have answered is gone quiet till they write again, and someone let in
 * who's waiting for staff is to check (held's tab).
 */
export const TAB = `CASE WHEN ${WAITS_ON_THEM} THEN 'asked' WHEN ${TO_ANSWER} THEN 'held' ELSE w.state END`;

/**
 * How many are in To check: those held whom staff haven't answered since
 * they last wrote, and those let in, or stray, whose newest message waits
 * for staff (TAB).
 */
export async function toCheck(): Promise<number> {
  const [{ n }] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM waiting_room w WHERE ${TAB} = 'held'`);
  return n;
}

/** How long after the waiting room's notification was last emailed it's emailed again, while anyone waits. */
export const REMIND_HOURS = 12;

const notified = waitingRoomCopy.notification;

/** Everyone in To check, as one notification, counting them. Its page lists them, so it shows no strip. */
export const waitingRoomWaits = defineKind({
  kind: "waiting-room",
  look: async () => (await toCheck()) || null,
  words: (people) => ({
    title: notified.title,
    detail: notified.detail(people),
    action: notified.action,
    href: WAITING_ROOM_PATH,
  }),
  sweep: (_open, request) => countWaitingRoom(request),
});

/**
 * Counts those in To check: opening the waiting room's notification when
 * someone first waits, emailed with a link to the site `request` came to;
 * emailing it again once REMIND_HOURS have passed since it last was, while
 * anyone still waits; and ending it once nobody does.
 */
export async function countWaitingRoom(request: Request | undefined): Promise<void> {
  const people = await toCheck();
  if (!people) return ended("waiting-room", { nothing: true });
  const [{ last }] = await query<{ last: Date | null }>(
    `SELECT max(s.sent_at) AS last FROM notifications n JOIN notification_sends s ON s.notification_id = n.id
     WHERE n.kind = 'waiting-room' AND n.ended_at IS NULL`,
  );
  const due = last !== null && now().getTime() - last.getTime() >= REMIND_HOURS * 60 * 60 * 1000;
  await notify(waitingRoomWaits, { nothing: true }, { people }, request, { again: due });
}
