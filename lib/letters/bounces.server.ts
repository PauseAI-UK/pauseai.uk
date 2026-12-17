import "server-only";
import { LETTER_STATUSES } from "./status";
import { query } from "@/lib/server/db.server";
import type { DeliveryProblem, Purpose } from "@/lib/email/email.server";
import type { PurposeHook } from "@/lib/email/delivery-problems.server";
import { letterEvent, transition } from "./lifecycle.server";
import { noticeToSender } from "./sending.server";
import { relayBounced } from "./relays.server";

// What a bounce or complaint of a letter's email does (each purpose's hook,
// which the sending layer calls once it has recorded the problem:
// lib/email/delivery-problems.server.ts).

/**
 * Marks a letter bounced or complained about, with an event saying why,
 * whatever its status: the email went, whatever has happened to the letter
 * since. Says whether it was marked.
 */
async function markLetter(letterId: number, problem: DeliveryProblem): Promise<boolean> {
  const status = problem.kind === "complaint" ? "spam_complaint" : "bounced";
  const [moved] = await transition(letterId, LETTER_STATUSES, status, {
    event: status,
    details: { ...problem.details, reason: problem.reason, email: problem.address },
  });
  return !!moved;
}

/**
 * A letter's bounce or complaint: the letter says so, and for a hard bounce
 * of one from the letters inbox, its sender is told, by a later run if not
 * now (tellOfBounces in queue.server.ts). Staff hear of the MP's
 * address once it's blocked (delivery-problems.server.ts). One from the
 * sender, who's on Cc, says nothing of the letter.
 */
const letterProblem: PurposeHook = async ({ letterId }, problem) => {
  const [fromSender] = await query(
    `SELECT 1 FROM letters_from_supporters s JOIN form_entries f ON f.id = s.entry_id
     WHERE s.id = $1 AND f.email_lower = lower(trim($2))`,
    [letterId, problem.address],
  );
  if (fromSender || !(await markLetter(letterId!, problem)) || problem.kind !== "hard") return;
  // One from the letters inbox: its sender is told it hasn't reached their MP, in our own words, never the bounce.
  const [proxied] = await query("SELECT 1 FROM letters_from_supporters WHERE id = $1 AND proxy_id IS NOT NULL", [
    letterId,
  ]);
  if (proxied) await noticeToSender(letterId!, "bounced");
};

/**
 * A relay's bounce. One to the MP that bounced hard is marked so and the
 * supporter told, as a letter's is; one to the supporter blocks their
 * address (recordProblem), so later relays to them are held. Either way the
 * letter's history says so; a soft bounce is only noted, as Gmail keeps
 * trying.
 */
const relayProblem: PurposeHook = async ({ letterId, rfcMessageId }, problem) => {
  const [toMp] = await query<{ id: number }>(
    "SELECT id::int AS id FROM letter_relays WHERE rfc_message_id = $1 AND NOT to_supporter",
    [rfcMessageId],
  );
  await letterEvent(letterId!, problem.kind === "soft" ? "relay_delayed" : "relay_bounced", {
    email: problem.address,
    reason: problem.reason,
  });
  if (toMp && problem.kind !== "soft") await relayBounced(toMp.id, letterId!);
};

/** The supporter's copy bounced: their address is blocked (recordProblem), and the history says so. */
const copyProblem: PurposeHook = async ({ letterId }, problem) => {
  await letterEvent(letterId!, problem.kind === "soft" ? "copy_delayed" : "copy_bounced", {
    email: problem.address,
    reason: problem.reason,
  });
};

/** The second send, or the supporter's copy of it, bounced: the address is blocked (recordProblem), and the history says so. */
const secondSendProblem =
  (event: "second_bounced" | "second_copy_bounced"): PurposeHook =>
  async ({ letterId }, problem) => {
    await letterEvent(letterId!, event, { email: problem.address, reason: problem.reason, kind: problem.kind });
  };

/** A mailing's letter's bounce: the letter says so, and its mailing's page counts it. */
const mailingProblem: PurposeHook = async ({ letterId }, problem) => {
  await markLetter(letterId!, problem);
};

/** What each of letters' emails does about its bounce or complaint. */
export const letterBounces = {
  letter: letterProblem,
  "letter-copy": copyProblem,
  "second-send": secondSendProblem("second_bounced"),
  "second-send-copy": secondSendProblem("second_copy_bounced"),
  relay: relayProblem,
  mailing: mailingProblem,
} satisfies Partial<Record<Purpose, PurposeHook>>;
