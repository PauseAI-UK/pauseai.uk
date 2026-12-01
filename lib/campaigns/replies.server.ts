import "server-only";
import { replyToCheck } from "@/lib/letters/copy-states";
import { markNeedsNothing } from "@/lib/letters/replies.server";
import { countMailingReplies } from "@/lib/mailings/reply-notifications.server";
import { query } from "@/lib/server/db.server";
import { countCampaignReplies } from "./reply-notifications.server";

// Politicians' replies to a campaign's letters that wait for staff
// (replyToCheck in lib/letters/copy-states.ts), on the letter's page. The
// site relays each to the supporter who wrote, so staff don't answer them:
// they record the politician's answer to the campaign's ask, which deals
// with every reply of theirs that came before it, or say a reply needs
// nothing.

/**
 * The politician's reply on supporter's letter `letterId` that its page
 * puts the buttons under: their latest, while any reply waits for staff
 * (replyToCheck), by its ID; or null if none waits.
 */
export async function campaignReplyWaiting(letterId: number): Promise<number | null> {
  const [reply] = await query<{ id: number }>(
    `SELECT r.id::int AS id FROM letter_replies r
       JOIN letters_from_supporters s ON s.id = r.letter_id JOIN campaigns c ON c.slug = s.campaign
     WHERE r.letter_id = $1 AND ${replyToCheck("c.ask")}
     ORDER BY r.at DESC, r.id DESC LIMIT 1`,
    [letterId],
  );
  return reply?.id ?? null;
}

/**
 * Counts the replies waiting again, a campaign's and a mailing's, as an
 * answer set to an ask both share deals with both.
 */
export async function countLetterReplies(): Promise<void> {
  await countCampaignReplies(undefined);
  await countMailingReplies(undefined);
}

/**
 * Marks reply `replyId` to a campaign's letter, and so those before it, as
 * needing nothing, by staff member `by` (markNeedsNothing in
 * lib/letters/replies.server.ts), and counts the campaigns' replies waiting
 * again. Says whether it did.
 */
export async function markCampaignReplyDone(replyId: number, by: string): Promise<boolean> {
  const marked = await markNeedsNothing(replyId, by, "supporter");
  if (marked) await countCampaignReplies(undefined);
  return marked;
}
