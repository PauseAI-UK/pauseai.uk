import "server-only";
import { query } from "@/lib/server/db.server";
import type { SendHooks } from "./email.server";
import { blockedPolitician, POLITICIAN_AT } from "./notification-lookups.server";
import { defineKind, ended, notify } from "./notify.server";
import { emailCopy } from "./copy";

// A politician in office whose address is blocked, as a notification: open
// while the address is blocked and still theirs, so it ends when staff
// unblock it, which deletes the block, or change the politician's address.

const words = emailCopy.addressBlocked;

/** A blocked politician's address, ending once it's unblocked or no longer theirs. */
export const addressBlocked = defineKind({
  kind: "address-blocked",
  look: blockedPolitician,
  words: (blocked) => ({
    title: words.title(blocked.name),
    detail: words.detail,
    action: words.action,
    href: `/staff/politicians/people/${blocked.id}`,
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
 * in office, linking to the site `request` came to.
 */
export async function notifyIfPoliticianBlocked(address: string, request: Request | undefined): Promise<void> {
  const [politician] = await query(`SELECT 1 FROM email_blocks b ${POLITICIAN_AT} WHERE b.address = $1`, [address]);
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
