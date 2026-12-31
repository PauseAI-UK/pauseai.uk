import { staffHref } from "@/lib/staff-links";
import "server-only";
import { query } from "@/lib/server/db.server";
import type { SendHooks } from "./email.server";
import { gmailMessageLink } from "@/lib/gmail-links";
import { notify } from "./notify.server";
import { defineKind, ended, type OpenNotification } from "@/lib/notifications/records.server";
import { emailCopy } from "./copy";

// A politician in office whose address is blocked, as a notification: open
// while the address is blocked and still theirs, so it ends when staff
// unblock it, which deletes the block, or change the politician's address.

/** A politician in office at the blocked address `b`. */
const POLITICIAN_AT = "JOIN notable_people p ON p.email_lower = b.address AND p.status = 'in_office'";

/**
 * A blocked address's politician in office, the first if several share it,
 * by their ID and name, what the mail server said, and for a bounce read from a Gmail mailbox, a
 * link to it there. Null once it's unblocked or no politician's in office.
 */
async function blockedPolitician({ blockedAddress }: OpenNotification) {
  const [blocked] = await query<{
    id: number;
    name: string;
    reason: string;
    account: string | null;
    gmailId: string | null;
  }>(
    `SELECT p.id::int, p.name, pr.reason, pr.details->>'account' AS account, pr.gmail_message_id AS "gmailId"
     FROM email_blocks b JOIN email_problems pr ON pr.id = b.problem_id ${POLITICIAN_AT}
     WHERE b.address = $1 ORDER BY p.id LIMIT 1`,
    [blockedAddress],
  );
  if (!blocked) return null;
  return {
    id: blocked.id,
    name: blocked.name,
    address: blockedAddress!,
    reason: blocked.reason,
    bounce: blocked.account && blocked.gmailId ? gmailMessageLink(blocked.account, blocked.gmailId) : null,
  };
}

const words = emailCopy.addressBlocked;

/** A blocked politician's address, ending once it's unblocked or no longer theirs. */
export const addressBlocked = defineKind({
  kind: "address-blocked",
  look: blockedPolitician,
  words: (blocked) => ({
    title: words.title(blocked.name),
    detail: words.detail,
    action: words.action,
    href: staffHref.politician(blocked.id),
    extra: [
      words.address(blocked.address),
      words.said(blocked.reason),
      ...(blocked.bounce ? [words.bounce(blocked.bounce)] : []),
    ],
  }),
  /** Ends each whose address is unblocked, as deleting a block does by itself, or no longer a politician's in office. */
  async sweep(open) {
    const rows = await query<{ address: string }>(
      `SELECT DISTINCT b.address FROM email_blocks b ${POLITICIAN_AT} WHERE b.address = ANY($1::text[])`,
      [open.map((notification) => notification.blockedAddress)],
    );
    const still = new Set(rows.map((row) => row.address));
    for (const { blockedAddress } of open) {
      if (!still.has(blockedAddress!)) await ended("address-blocked", { blockedAddress: blockedAddress! });
    }
  },
});

/**
 * Opens a notification for `address`, just blocked, if it's a politician's
 * in office.
 */
export async function notifyIfPoliticianBlocked(address: string): Promise<void> {
  const [politician] = await query(`SELECT 1 FROM email_blocks b ${POLITICIAN_AT} WHERE b.address = $1`, [address]);
  if (politician) await notify(addressBlocked, { blockedAddress: address }, {});
}

/**
 * What sending does about an address the provider's refusal just blocked:
 * opens its notification if it's a politician's. For every email sent by
 * send() (sending.server.ts).
 */
export const sendHooks: SendHooks = {
  blocked: (address) => notifyIfPoliticianBlocked(address),
};
