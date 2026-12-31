import "server-only";
import type { Sweep } from "@/lib/server/import-runs.server";
import { jobFailed, jobProblems } from "@/lib/email/job-notifications.server";
import { broadcastReplies } from "@/lib/broadcasts/reply-notifications.server";
import { waitingRoomWaits } from "@/lib/broadcasts/waiting-room-count.server";
import { sweepNotifications } from "@/lib/email/notify.server";
import { type OpenKind } from "@/lib/notifications/records.server";
import type { NotificationKindName } from "@/lib/notifications/kinds";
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

// The notifications' sweep, for the jobs that can run it (`sweeps` in JOBS,
// lib/import-runs.ts): each hands it to asRun(), which runs it for the
// organisation's one sweeper (sweeperOf()). It imports every kind, from
// every feature that opens one, so only a sweeping job's module imports it:
// a job that many storyboard flows run, such as the Luma import, would
// otherwise have each of them reach every feature's notifications.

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
 * The sweep of every kind, for a job's run: each kind ends its
 * notifications that are no longer true, then those whose email failed are
 * sent again (sweepNotifications in lib/email/notify.server.ts). `request`
 * is the job's call, for links in the emails; a staff member's run has
 * none.
 */
export function sweepEveryKind(): Sweep {
  return () => sweepNotifications(Object.values(OPEN_KINDS));
}
