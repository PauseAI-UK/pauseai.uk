import "server-only";
import { query } from "@/lib/server/db.server";
import type { Purpose } from "@/lib/email/email.server";
import type { PurposeHook } from "@/lib/email/delivery-problems.server";

// What a bounce or complaint of a copy of a broadcast does (its purpose's
// hook, which the sending layer calls once it has recorded the problem:
// lib/email/delivery-problems.server.ts).

/**
 * What a copy of a broadcast's bounce or complaint does, the bounce kept
 * on its send by the sending layer: a hard bounce marks it failed; a
 * complaint is an opt-out from it, in its history once, though Postmark
 * may report it twice, and of every bulk email, which recordProblem keeps. A soft bounce does nothing more, as
 * Postmark tries again, which shows the copy as delayed (COPY_STATE in
 * pages.server.ts).
 */
const broadcastProblem: PurposeHook = async (sent, problem) => {
  if (problem.kind === "soft") return;
  const [copy] = await query<{ id: number }>(
    "SELECT broadcast_message_id::int AS id FROM sends WHERE id = $1 AND broadcast_message_id IS NOT NULL",
    [sent.sendId],
  );
  if (!copy) return;
  if (problem.kind === "hard") {
    await query("UPDATE broadcast_messages SET status = 'failed' WHERE id = $1", [copy.id]);
    return;
  }
  await query(
    `INSERT INTO broadcast_message_events (message_id, kind, details)
     SELECT $1, 'opted-out', jsonb_build_object('reason', $2::text)
     WHERE NOT EXISTS (SELECT 1 FROM broadcast_message_events WHERE message_id = $1 AND kind = 'opted-out')`,
    [copy.id, problem.reason],
  );
};

/** What broadcasts' emails do about a bounce or complaint. */
export const broadcastBounces = { broadcast: broadcastProblem } satisfies Partial<Record<Purpose, PurposeHook>>;
