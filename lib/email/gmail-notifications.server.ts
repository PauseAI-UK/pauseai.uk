import "server-only";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import { staffLink } from "./notifications.server";
import { ended, notify, type OpenKind, type OpenNotification } from "./notify.server";
import { emailCopy } from "./copy";

// A staff account's Gmail that Google disconnected, as a notification about
// it, its own account's. The letters and policy inboxes' are their own
// kind, red, on Scheduled jobs, as the site depends on them. Open until
// it's connected again.

/** Where an account connects its Gmail: its own page. */
const ACCOUNT_PATH = "/staff/me";

/** Whether `account`'s Gmail is still disconnected. */
async function disconnected(account: string): Promise<boolean> {
  const [row] = await query("SELECT 1 FROM staff_accounts WHERE email = $1 AND gmail_token IS NULL", [account]);
  return !!row;
}

/** Whose Gmail, what stops, and where to connect it again. */
async function message({ gmailAccount }: OpenNotification, request: Request | undefined) {
  if (!(await disconnected(gmailAccount!))) return null;
  const words = emailCopy.notifications.gmailDisconnected;
  return {
    subject: words.subject(gmailAccount!),
    text: words.body(gmailAccount!, gmailAccount === config.lettersInbox, staffLink(ACCOUNT_PATH, request)),
  };
}

/** Ends each of `open` whose Gmail is connected again. */
async function sweep(open: OpenNotification[], kind: OpenKind["kind"]) {
  for (const { gmailAccount } of open) {
    if (!(await disconnected(gmailAccount!))) await ended(kind, { gmailAccount: gmailAccount! });
  }
}

/** A staff member's Gmail disconnected: theirs, on their own page. */
export const gmailDisconnected: OpenKind = {
  kind: "gmail-disconnected",
  message,
  sweep: (open) => sweep(open, "gmail-disconnected"),
};

/** The letters or policy inbox's Gmail disconnected: on Scheduled jobs, for whoever can log in as it. */
export const inboxDisconnected: OpenKind = {
  kind: "inbox-disconnected",
  message,
  sweep: (open) => sweep(open, "inbox-disconnected"),
  strip: () => ({ ...emailCopy.notifications.inboxDisconnectedStrip, href: ACCOUNT_PATH }),
};

/** Opens the notification of `account`'s Gmail, just disconnected: an inbox the site depends on, or a person's. */
export async function notifyDisconnected(account: string): Promise<void> {
  const inbox = account === config.lettersInbox || account === config.policyInbox;
  await notify(inbox ? inboxDisconnected : gmailDisconnected, { gmailAccount: account }, {}, undefined);
}
