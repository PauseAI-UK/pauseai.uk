// What a broadcast, and each supporter's copy of it, hold of how they went
// (mailings.wait_reason, broadcast_messages and broadcast_message_events),
// each list once. The CHECKs list the same, and
// netlify/database/check-constraints.test.ts compares the two.
import { SEND_EVENTS, type SendEventKind } from "@/lib/email/send-events";

/**
 * Why a broadcast is waiting: CiviCRM didn't answer its check, no pull has
 * completed for a day, or WhatsApp hasn't approved a text's template yet.
 */
export const WAIT_REASONS = ["civicrm", "pull", "approval"] as const;
export type WaitReason = (typeof WAIT_REASONS)[number];

/**
 * Why a broadcast stopped before it had all gone: it waited too long for
 * CiviCRM, or reached its finish before WhatsApp approved its template
 * ("approval"); it reached its finish before it had all gone ("limit"),
 * WhatsApp paused or disabled a text's template, it reached its finish while
 * it waited for CiviCRM ("late"), or its copies kept failing ("failing").
 */
export const STOP_REASONS = [...WAIT_REASONS, "limit", "template", "late", "failing"] as const;
export type StopReason = (typeof STOP_REASONS)[number];

/**
 * What each reason a broadcast waits has it do. `forTemplate`: it waits for
 * WhatsApp to approve a text's template, so the wait ends once WhatsApp
 * does, and the broadcast's own strip and sentence say so, where a pause
 * says any other wait. `tillFinish`: it waits till the broadcast's finish,
 * however long that is, rather than WAIT_DAYS (approvalEndsAt, waitEndsAt).
 */
export const WAIT_REASON_FACTS = {
  civicrm: { forTemplate: false, tillFinish: false },
  pull: { forTemplate: false, tillFinish: false },
  approval: { forTemplate: true, tillFinish: true },
} as const satisfies Record<WaitReason, { forTemplate: boolean; tillFinish: boolean }>;

/** A reason a broadcast waits that a pause says (SendingPause): one not for a template (WAIT_REASON_FACTS). */
export type PauseWaitReason = {
  [R in WaitReason]: (typeof WAIT_REASON_FACTS)[R]["forTemplate"] extends true ? never : R;
}[WaitReason];

/** A reason a broadcast waits for a template, which its own strip and sentence say. */
export type TemplateWaitReason = Exclude<WaitReason, PauseWaitReason>;

/** Whether a broadcast waiting for `reason` waits for WhatsApp to approve a text's template. */
export const forTemplate = (reason: WaitReason): reason is TemplateWaitReason => WAIT_REASON_FACTS[reason].forTemplate;

/** A broadcast's wait_reason as why it waits, or null for none, or for why it stopped. */
export const waitReasonOf = (reason: StopReason | null): WaitReason | null =>
  WAIT_REASONS.find((one) => one === reason) ?? null;

/**
 * What each reason a broadcast stops has it do. `keepsSaid`: it keeps what
 * CiviCRM last said, and how its check failed, for its page, as a broadcast
 * keeps those only while CiviCRM's check is why. `countsRefused`: those its
 * sends refused (SEND_AGAIN), which Resume sends to, count among those it
 * didn't reach, as its copies kept failing.
 */
export const STOP_REASON_FACTS = {
  civicrm: { keepsSaid: true, countsRefused: false },
  pull: { keepsSaid: false, countsRefused: false },
  approval: { keepsSaid: false, countsRefused: false },
  limit: { keepsSaid: false, countsRefused: false },
  template: { keepsSaid: false, countsRefused: false },
  late: { keepsSaid: false, countsRefused: false },
  failing: { keepsSaid: false, countsRefused: true },
} as const satisfies Record<StopReason, { keepsSaid: boolean; countsRefused: boolean }>;

/** Where a copy is in being sent. */
export const COPY_STATUSES = ["scheduled", "sending", "sent", "delivered", "failed", "skipped", "cancelled"] as const;
export type BroadcastCopyStatus = (typeof COPY_STATUSES)[number];

/**
 * Why a copy wasn't sent, as expected. A number not written in full
 * (bad-number) is no longer skipped for, but older copies hold it.
 */
export const COPY_SKIP_REASONS = [
  "blocked",
  "unsubscribed",
  "no-permission",
  "not-on-whatsapp",
  "suppressed",
  "bad-number",
  "not-going",
] as const;
export type BroadcastSkipReason = (typeof COPY_SKIP_REASONS)[number];

/** What the person did about a copy, kept on the copy (broadcast_message_events.kind). */
export const COPY_OWN_EVENTS = ["opted-out", "replied"] as const;

/** What became of a copy, as its history shows it: each time it went, what its provider said, and what the person did. */
export const COPY_EVENTS = ["sent", ...SEND_EVENTS, ...COPY_OWN_EVENTS] as const;
export type BroadcastCopyEvent = (typeof COPY_EVENTS)[number];

/** What WhatsApp says became of our answer to a reply, the only events an answer has. */
export type AnswerEventKind = Extract<SendEventKind, "delivered" | "read" | "failed">;

/**
 * Why a copy that wasn't refused never went: skipped, and why; its
 * broadcast stopped by itself, and why, or held by WhatsApp's limit till it
 * did; or cancelled by us.
 */
const NEVER_WENT_WHYS = [...COPY_SKIP_REASONS, ...STOP_REASONS, "whatsapp-limit", "cancelled"] as const;
export type NeverWentWhy = (typeof NEVER_WENT_WHYS)[number];

/** `why`, a skip reason or why a copy is in its state, as why one that never went didn't; throws on any other. */
export function neverWentWhy(why: string | null): NeverWentWhy {
  const known = NEVER_WENT_WHYS.find((one) => one === why);
  if (known === undefined) throw new Error(`A copy that never went has no words for why: ${why}`);
  return known;
}
