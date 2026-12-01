import "server-only";
import { config } from "@/lib/server/config.server";
import { siteUrlIfKnown } from "@/lib/site-url.server";
import { sendWith } from "./email.server";
import { nameLine, notifyDomain } from "@/lib/server/outside-services/postmark.server";
import { problem } from "@/lib/server/problems.server";
import { staffAddressLine } from "./staff-address.server";
import { emailCopy, emailProblems } from "./copy";

// A notification's email (notify.server.ts) to the notification inbox
// (NOTIFICATION_INBOX), copied to the staff it's for; and the links in it.
// Nothing is sent where the variable isn't set.

/**
 * The address of `path` on the site, for a link in a notification: from
 * siteUrl(), or where this build can't say, as a Server Action on a local
 * build can't, the path alone.
 */
export function staffLink(path: string, request: Request | undefined): string {
  return siteUrlIfKnown(path, request)?.href ?? path;
}

/**
 * The Reply-To of a staff email from noreply: everyone it went to, `lines`
 * as its To and Cc have them, so a reply reaches them all, as staff talk it
 * over, rather than an address no one reads.
 */
export const replyToAll = (...lines: (string | null | undefined)[]) => lines.filter(Boolean).join(", ");

/**
 * Emails a notification, `subject` and `text`, to the notification inbox,
 * copied to `cc`, the staff it's for, such as a broadcast's watchers. A
 * reply goes to them all. Says whether it went.
 */
export async function emailNotification(subject: string, text: string, cc: string[] = []): Promise<boolean> {
  const inbox = config.notificationInbox;
  if (!inbox) {
    problem(emailProblems.noInbox());
    return false;
  }
  const to = nameLine(emailCopy.inboxNames.notifications, inbox);
  const copied = (await Promise.all(cc.map(staffAddressLine))).join(", ");
  const result = await sendWith(
    // Nothing more to do about a staff address the provider refuses, as it's never a politician's.
    {},
    {
      From: `PauseAI UK <noreply@${notifyDomain()}>`,
      To: to,
      ...(copied && { Cc: copied }),
      ReplyTo: replyToAll(to, copied),
      Subject: subject,
      TextBody: text,
      Tag: "staff-alert",
    },
    "staff-alert",
    null,
  );
  return result.sent;
}
