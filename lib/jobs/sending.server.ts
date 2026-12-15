import "server-only";
import { JOBS } from "@/lib/import-runs";
import type { SendingResult } from "@/lib/import-run-types";
import { asRun } from "@/lib/server/import-runs.server";
import { alertStaffOfRun, jobFailed, jobProblems } from "@/lib/email/job-notifications.server";
import { sendLetterQueue } from "@/lib/letters/queue.server";
import { uncertainLetters } from "@/lib/letters/sending.server";
import { reportUncertain, sendDueLetters, startDueMailings } from "@/lib/mailings/sending.server";
import { sendDueBroadcasts, startDueBroadcasts } from "@/lib/broadcasts/sending.server";
import { checkTemplates } from "@/lib/broadcasts/whatsapp-templates.server";
import { broadcastReplies } from "@/lib/broadcasts/reply-notifications.server";
import { waitingRoomWaits } from "@/lib/broadcasts/waiting-room-count.server";
import { sweepNotifications, type OpenKind } from "@/lib/email/notify.server";
import type { NotificationKindName } from "@/lib/email/notification-kinds";
import { errorSeenKind } from "@/lib/oversight/error-notifications.server";
import {
  broadcastGaveUp,
  broadcastWaiting,
  templateApproved,
  templateQuality,
  templateRejected,
  templateStopped,
  templateSubmitted,
  whatsAppAlert,
} from "@/lib/broadcasts/broadcast-notifications.server";
import { unmatchedMail } from "@/lib/letters/unmatched-notifications.server";
import { addressBlocked } from "@/lib/email/address-notifications.server";
import { mailingReplies } from "@/lib/mailings/reply-notifications.server";
import { campaignReplies } from "@/lib/campaigns/reply-notifications.server";
import { conferenceWaiting } from "@/lib/conferences/waiting.server";
import { importHeld } from "@/lib/politicians/import-notifications.server";
import { lettersNotUnderstood } from "./inbox-notifications.server";
import { eventUntagged } from "@/lib/events/tag-notifications.server";
import { pressFinds } from "@/lib/press/find-notifications.server";
import { gmailDisconnected, inboxDisconnected } from "@/lib/email/gmail-notifications.server";

const JOB = "send-mailings";

/**
 * Every kind of notification, by its name, as the feature that opens it
 * defines it, in the order the sweep takes them. A kind left out, or under
 * another's name, is a type error.
 */
export const OPEN_KINDS: { [Name in NotificationKindName]: OpenKind<unknown, Name> } = {
  "address-blocked": addressBlocked,
  "mailing-replies": mailingReplies,
  "campaign-replies": campaignReplies,
  "broadcast-replies": broadcastReplies,
  "import-held": importHeld,
  "job-failed": jobFailed,
  "job-problems": jobProblems,
  "letters-not-understood": lettersNotUnderstood,
  "event-untagged": eventUntagged,
  "conference-waiting": conferenceWaiting,
  "press-finds": pressFinds,
  "gmail-disconnected": gmailDisconnected,
  "inbox-disconnected": inboxDisconnected,
  "error-seen": errorSeenKind,
  "waiting-room": waitingRoomWaits,
  "broadcast-waiting": broadcastWaiting,
  "broadcast-gave-up": broadcastGaveUp,
  "template-submitted": templateSubmitted,
  "template-approved": templateApproved,
  "template-rejected": templateRejected,
  "template-stopped": templateStopped,
  "template-quality": templateQuality,
  "whatsapp-alert": whatsAppAlert,
  "unmatched-mail": unmatchedMail,
};

/**
 * One run of the sending, kept in the import log: first marking letters a
 * stopped run left sending as uncertain (uncertainLetters), so a mailing
 * with one can finish; then the letters inbox's queue
 * (lib/letters/queue.server.ts), then the mailings due and their letters
 * (mailing-sending.ts), then what WhatsApp has decided of our templates
 * (whatsapp-templates.server.ts), then the broadcasts to supporters due and their
 * copies (lib/broadcasts/sending.server.ts), then the day's email about
 * who's held in the WhatsApp waiting room
 * (lib/broadcasts/waiting-room-count.server.ts), then the notifications
 * (sweepNotifications in lib/email/notify.server.ts), for its budget (JOBS) in all, short of what Netlify
 * gives a function, so a slow last send still finishes. The background
 * function that runs every job (netlify/functions/run-job-background) runs it again until
 * it's done. `request` is the job's call, for links in alerts; a staff
 * member's run has none.
 */
export async function runSending(startedBy: string, request?: Request): Promise<SendingResult> {
  const { result } = await asRun(JOB, startedBy, alertStaffOfRun, async () => {
    const until = Date.now() + JOBS[JOB].budgetMs;
    await uncertainLetters(reportUncertain);
    const queue = await sendLetterQueue(until);
    const started = await startDueMailings();
    const result: SendingResult = { started, ...(await sendDueLetters({ until })), queue };
    // What WhatsApp has decided of our templates first, so a text on one it has paused doesn't go.
    await checkTemplates();
    const broadcasts = { started: await startDueBroadcasts(), ...(await sendDueBroadcasts(until)) };
    result.broadcasts = broadcasts;
    await sweepNotifications(Object.values(OPEN_KINDS), request);
    const anything =
      started.length + result.sent + result.failed + queue.sent + broadcasts.started.length + broadcasts.sent > 0;
    return { status: anything ? "ok" : "unchanged", result } as const;
  });
  return result;
}
