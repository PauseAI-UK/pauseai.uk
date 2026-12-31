import "server-only";
import { query } from "@/lib/server/db.server";
import { recordProblem, type Complained, type DeliveryProblem, type Purpose } from "./email.server";
import { notifyIfPoliticianBlocked } from "./address-notifications.server";
import { bareAddress } from "@/lib/email-parsing/addresses";

// What happens when an email bounces or is complained about: the address is
// recorded and, for a hard bounce or complaint, blocked (email.server.ts), then the
// email's own purpose decides what else to do. What each purpose does is its
// feature's, handed in as DeliveryHooks (lib/oversight/delivery-problems.server.ts).

/** The email a problem is about, as we sent it: its send (sends.id) among the rest. */
export type Sent = { sendId: number; purpose: Purpose; letterId: number | null; rfcMessageId: string | null };

/**
 * What each kind of problem adds to its send's events, once: a bounce, hard
 * or soft. A complaint is the person's, not the provider's word on the
 * send, so it adds none.
 */
const SEND_EVENT = {
  hard: "bounced",
  soft: "soft-bounced",
  complaint: null,
} as const satisfies Record<DeliveryProblem["kind"], string | null>;

/** What a purpose does about its email's problem. */
export type PurposeHook = (sent: Sent, problem: DeliveryProblem) => Promise<void>;

/**
 * What the features that send do about a problem: each purpose's own hook,
 * or null for one that does nothing more; and what a complaint means.
 */
export type DeliveryHooks = { purposes: Record<Purpose, PurposeHook | null>; complained: Complained };

/**
 * Records a bounce or complaint, then, if we sent the email it was about,
 * adds a bounce to its send's events and hands it to the email's purpose. A politician's address it blocks, from any
 * email or none we can place, opens a notification, once the purpose has
 * marked its letter.
 */
export async function handleDeliveryProblemWith(hooks: DeliveryHooks, problem: DeliveryProblem): Promise<void> {
  const blocked = await recordProblem(problem, hooks.complained);
  const [sent] = await query<Sent>(
    `SELECT s.id::int AS "sendId", s.purpose, s.letter_id::int AS "letterId", e.rfc_message_id AS "rfcMessageId"
     FROM sends s JOIN email_sends e ON e.send_id = s.id WHERE s.message_id = $1`,
    [problem.messageId],
  );
  const event = SEND_EVENT[problem.kind];
  if (sent && event) {
    await query(
      `INSERT INTO send_events (send_id, kind, details) SELECT $1, $2, jsonb_build_object('reason', $3::text)
       WHERE NOT EXISTS (SELECT 1 FROM send_events WHERE send_id = $1 AND kind = $2)`,
      [sent.sendId, event, problem.reason],
    );
  }
  const hook = sent && hooks.purposes[sent.purpose];
  if (hook) await hook(sent, problem);
  if (blocked) await notifyIfPoliticianBlocked(bareAddress(problem.address));
}
