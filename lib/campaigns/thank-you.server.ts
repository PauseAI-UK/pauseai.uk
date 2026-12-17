import "server-only";
import { query } from "@/lib/server/db.server";
import { CHANGEABLE, type SecondSendState } from "./second-send";

// What a campaign's thank-you page shows and does after a letter is sent,
// asked by the letter's writer_key, which only the browser that sent it
// holds: the second send, which the writer can cancel and ask for again
// until it's taken to send.

/** What the thank-you page shows of a letter. */
export type AfterSending = {
  /** Its second send, if it was offered: what became of it, and when it goes. */
  secondSend: { state: SecondSendState; at: string } | null;
};

/** Whether `key` could be a writer_key, so a stranger's guess never reaches the database as a bad uuid. */
function isKey(key: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
}

/** The letter whose key this is: its ID, second send, and its campaign's time for it. */
async function letterByKey(key: string) {
  if (!isKey(key)) return undefined;
  const [letter] = await query<{
    id: number;
    secondSend: SecondSendState | null;
    at: Date | null;
  }>(
    `SELECT s.id::int AS id, s.second_send AS "secondSend", c.second_send_at AS at
     FROM letters_from_supporters s JOIN campaigns c ON c.slug = s.campaign
     WHERE s.writer_key = $1`,
    [key],
  );
  return letter;
}

/** What the thank-you page shows of the letter whose key this is; undefined for a key that's none. */
export async function afterSending(key: string): Promise<AfterSending | undefined> {
  const letter = await letterByKey(key);
  if (!letter) return undefined;
  return {
    secondSend: letter.secondSend && letter.at ? { state: letter.secondSend, at: letter.at.toISOString() } : null,
  };
}

/**
 * Cancels the second send of the letter whose key this is, or, with
 * `wanted`, asks for it again: only while it hasn't been taken to send.
 * Says what it is now, or undefined for a key that's none or one with no
 * second send.
 */
export async function chooseSecondSend(key: string, wanted: boolean): Promise<SecondSendState | undefined> {
  const letter = await letterByKey(key);
  if (!letter?.secondSend) return undefined;
  const [changed] = await query<{ state: SecondSendState }>(
    `UPDATE letters_from_supporters SET second_send = $2 WHERE id = $1 AND second_send = ANY($3)
     RETURNING second_send AS state`,
    [letter.id, wanted ? "wanted" : "cancelled", CHANGEABLE],
  );
  return changed?.state ?? letter.secondSend;
}
