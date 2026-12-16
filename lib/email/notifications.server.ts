import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { siteUrlIfKnown } from "@/lib/site-url.server";
import { sendWith } from "./email.server";
import { siteMailbox } from "@/lib/organisations";
import { staffAddressLine } from "./staff-address.server";

// A notification's email (notify.server.ts) to the staff it goes to; and
// the links in it.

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
 * Emails a notification, its `subject`, `text` and `html`, to `to`, the
 * staff it goes to, in one email, so a reply reaches them all. Its links
 * stay as written, as Postmark is told not to send them through its own
 * address. Says whether it went.
 */
export async function emailNotification(
  { subject, text, html }: { subject: string; text: string; html: string },
  to: string[],
): Promise<boolean> {
  const lines = (await Promise.all(to.map(staffAddressLine))).join(", ");
  const organisation = await currentOrganisation();
  const result = await sendWith(
    // Nothing more to do about a staff address the provider refuses, as it's never a politician's.
    {},
    {
      From: `${organisation.name} <${siteMailbox(organisation, "noreply")}>`,
      To: lines,
      ReplyTo: replyToAll(lines),
      Subject: subject,
      TextBody: text,
      HtmlBody: html,
      TrackLinks: "None",
      Tag: "staff-alert",
    },
    "staff-alert",
    null,
  );
  if (result.sent) return true;
  switch (result.why) {
    case "blocked":
    case "refused":
    case "later":
    // One whose send broke off may have gone, and counts as not: what sends it again (sweepNotifications in
    // notify.server.ts) may tell staff twice, where taking it as sent could tell them nothing.
    case "may-have-gone":
      return false;
  }
}
