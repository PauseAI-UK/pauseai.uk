// The fixture build's staff inboxes (lib/server/fixtures/fixture-env.mjs),
// as an email to one is addressed, and who gets notifications.
import type { OutboxEmail } from "@/lib/server/fixtures/outbox";

/** The policy inbox, where replies to letters sent before the letters inbox go. */
export const POLICY_INBOX = "policy@example.org";

/** The admin every database starts with, who gets what nobody deals with: everything, in a flow that sets nobody to deal with anything. */
export const ADMIN = "admin@pauseai.uk";

/** Whether `email` went to `address`, among those on its To line, with a name or without. */
export const sentTo = (email: OutboxEmail, address: string) =>
  email.To.split(", ").some((line) => line === address || line.endsWith(`<${address}>`));
