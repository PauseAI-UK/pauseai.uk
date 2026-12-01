import "server-only";
import { query } from "@/lib/server/db.server";
import type { SendHooks } from "./email.server";
import { gmailMessageLink } from "./gmail-links";
import { staffLink } from "./notifications.server";
import { ended, notify, type OpenKind } from "./notify.server";
import { emailCopy } from "./copy";

// A politician in office whose address is blocked, as a notification: open
// while the address is blocked and still theirs, so it ends when staff
// unblock it, which deletes the block, or change the politician's address.

/** A politician in office at the blocked address `b`. */
const POLITICIAN = "JOIN notable_people p ON lower(p.email) = b.address AND p.status = 'in_office'";

/** A blocked politician's address, ending once it's unblocked or no longer theirs. */
export const addressBlocked: OpenKind = {
  kind: "address-blocked",
  /**
   * Whose it is, by the first politician in office at it, what the mail
   * server said, and a link to Addresses to fix; for a bounce read from a
   * Gmail mailbox, a link to it there.
   */
  async message({ blockedAddress }, request) {
    const [blocked] = await query<{ name: string; reason: string; account: string | null; gmailId: string | null }>(
      `SELECT p.name, pr.reason, pr.details->>'account' AS account, pr.gmail_message_id AS "gmailId"
       FROM email_blocks b JOIN email_problems pr ON pr.id = b.problem_id ${POLITICIAN}
       WHERE b.address = $1 ORDER BY p.id LIMIT 1`,
      [blockedAddress],
    );
    if (!blocked) return null;
    const words = emailCopy.alert.addressBlocked;
    const bounce = blocked.account && blocked.gmailId ? gmailMessageLink(blocked.account, blocked.gmailId) : undefined;
    const link = staffLink("/staff/politicians/addresses-to-fix", request);
    return {
      subject: words.subject(blocked.name),
      text: words.body(blocked.name, blockedAddress!, blocked.reason, link, bounce),
    };
  },
  /** Ends each whose address is unblocked, as deleting a block does by itself, or no longer a politician's in office. */
  async sweep(open) {
    const rows = await query<{ address: string }>(
      `SELECT DISTINCT b.address FROM email_blocks b ${POLITICIAN} WHERE b.address = ANY($1::text[])`,
      [open.map((notification) => notification.blockedAddress)],
    );
    const still = new Set(rows.map((row) => row.address));
    for (const { blockedAddress } of open) {
      if (!still.has(blockedAddress!)) await ended("address-blocked", { blockedAddress: blockedAddress! });
    }
  },
};

/**
 * Opens a notification for `address`, just blocked, if it's a politician's
 * in office, linking to the site `request` came to.
 */
export async function notifyIfPoliticianBlocked(address: string, request: Request | undefined): Promise<void> {
  const [politician] = await query(`SELECT 1 FROM email_blocks b ${POLITICIAN} WHERE b.address = $1`, [address]);
  if (politician) await notify(addressBlocked, { blockedAddress: address }, {}, request);
}

/**
 * What sending does about an address the provider's refusal just blocked:
 * opens its notification if it's a politician's. For every email sent by
 * send() (sending.server.ts).
 */
export const sendHooks: SendHooks = {
  blocked: (address) => notifyIfPoliticianBlocked(address, undefined),
};
