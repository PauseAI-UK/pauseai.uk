import { staffHref } from "@/lib/staff-links";
import "server-only";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import { notify } from "./notify.server";
import { defineKind, ended, type OpenKind, type OpenNotification } from "@/lib/notifications/records.server";
import { emailCopy } from "./copy";

// A staff account's Gmail that Google disconnected, as a notification about
// it, its own account's. The letters and policy inboxes' are their own
// kind, red, on Scheduled jobs, as the site depends on them. Open until
// it's connected again.

/** A staff account whose Gmail is disconnected, and whether it's the letters inbox. Null once it's connected again. */
async function disconnectedGmail({ gmailAccount }: OpenNotification) {
  const [row] = await query("SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM gmail_connections WHERE email = $1)", [
    gmailAccount,
  ]);
  return row ? { account: gmailAccount!, lettersInbox: gmailAccount === config.lettersInbox } : null;
}

const words = emailCopy.gmailDisconnected;

/** Whose Gmail, what stops, and where to connect it again: its own account page. */
const look = disconnectedGmail;
const wordsOf = ({ account, lettersInbox }: { account: string; lettersInbox: boolean }) => ({
  title: words.title(account),
  detail: words.detail(lettersInbox),
  action: words.action(account),
  href: staffHref.me,
});

/** Ends each of `open` whose Gmail is connected again. */
async function sweep(open: OpenNotification[], kind: OpenKind["kind"]) {
  for (const notification of open) {
    if (!(await disconnectedGmail(notification))) await ended(kind, { gmailAccount: notification.gmailAccount! });
  }
}

/** A staff member's Gmail disconnected: theirs, on their own page. */
export const gmailDisconnected = defineKind({
  kind: "gmail-disconnected",
  look,
  words: wordsOf,
  sweep: (open) => sweep(open, "gmail-disconnected"),
});

/** The letters or policy inbox's Gmail disconnected: on Scheduled jobs, for whoever can log in as it. */
export const inboxDisconnected = defineKind({
  kind: "inbox-disconnected",
  look,
  words: wordsOf,
  sweep: (open) => sweep(open, "inbox-disconnected"),
});

/** Opens the notification of `account`'s Gmail, just disconnected: an inbox the site depends on, or a person's. */
export async function notifyDisconnected(account: string): Promise<void> {
  const inbox = account === config.lettersInbox || account === config.policyInbox;
  await notify(inbox ? inboxDisconnected : gmailDisconnected, { gmailAccount: account }, {});
}
