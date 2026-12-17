import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { staffDay, staffDayTime } from "@/lib/staff-time";

// A campaign's second send: staff give a campaign a time and an opening
// line, and each letter written before that day whose writer kept the
// choice goes again then, in its first send's thread
// (lib/campaigns/second-send.server.ts). Times are PauseAI UK's, as only
// its campaigns write to MPs.

/** What a letter's writer chose, and what became of it after (letters_from_supporters.second_send). */
export const SECOND_SEND_STATES = ["declined", "wanted", "cancelled", "sending", "sent", "uncertain"] as const;
export type SecondSendState = (typeof SECOND_SEND_STATES)[number];

/** The states a writer can still change: they can cancel or ask for it again until it's taken to send. */
export const CHANGEABLE: readonly SecondSendState[] = ["wanted", "cancelled"];

/**
 * Whether a letter written at `at` is offered the second send at
 * `secondSendAt`: until the day it goes begins, in the UK, so it's never
 * offered for the same day.
 */
export function offersSecondSend(secondSendAt: string | undefined, at: Date): secondSendAt is string {
  if (!secondSendAt) return false;
  const day = (moment: Date) => staffDayTime(moment, PAUSEAI_UK_ORGANISATION).day;
  return day(at) < day(new Date(secondSendAt));
}

/**
 * When a second send goes, as the public pages say it: its day,
 * "Tuesday 5 January", and its time, "8am", or "8:15am": the quarter hour
 * its run of the sending is in (SENDING), as the few minutes past it the
 * run starts at aren't worth saying.
 */
export function secondSendWhen(secondSendAt: string): { day: string; time: string } {
  const at = new Date(secondSendAt);
  const { hour, minute } = staffDayTime(at, PAUSEAI_UK_ORGANISATION);
  const quarter = minute - (minute % 15);
  const clock = `${hour % 12 || 12}${quarter ? `:${String(quarter).padStart(2, "0")}` : ""}`;
  return { day: staffDay(at, PAUSEAI_UK_ORGANISATION), time: `${clock}${hour < 12 ? "am" : "pm"}` };
}
