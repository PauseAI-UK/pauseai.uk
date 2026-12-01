import "server-only";
import { query } from "@/lib/server/db.server";

// What someone in the waiting room said to join: apart from what the waiting
// room does (./waiting-room.server.ts), as every supporter's page reads it.

/** Their words since the message that asked to join, one message a line, for the check. */
export async function theirReply(personId: number): Promise<string> {
  const said = await query<{ body: string | null }>(
    `SELECT body FROM waiting_room_messages WHERE person_id = $1 AND NOT ours AND id > (
       SELECT min(id) FROM waiting_room_messages WHERE person_id = $1 AND NOT ours)
     ORDER BY id`,
    [personId],
  );
  return said.map((message) => message.body ?? "").join("\n");
}

/** Why someone joined: their reply to our welcome, in their own words, and when they sent it. */
export type JoiningReason = { words: string; at: Date };

/**
 * Why a supporter joined, if they came through the waiting room and were
 * approved: their reply, kept only in the chat, which their page shows with
 * their notes. None if they didn't reply.
 */
export async function joiningReason(supporterId: number): Promise<JoiningReason | undefined> {
  const [person] = await query<{ id: number; at: Date | null }>(
    `SELECT w.id::int AS id, (SELECT m.at FROM waiting_room_messages m WHERE m.person_id = w.id AND NOT m.ours
       ORDER BY m.id OFFSET 1 LIMIT 1) AS at
     FROM waiting_room w JOIN supporter_links l ON l.form_entry_id = w.entry_id
     WHERE l.supporter_id = $1 AND w.state = 'let-in'`,
    [supporterId],
  );
  if (!person?.at) return undefined;
  return { words: await theirReply(person.id), at: person.at };
}
