import "server-only";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import type { Organisation } from "@/lib/organisations";
import { checkMailingDoc, type MailingRecipientValues } from "@/lib/mailings/doc";
import { emailFor } from "@/lib/mailings/drafts.server";
import { escapeHtml } from "@/lib/letters/format";
import { query } from "@/lib/server/db.server";
import { bodyFor } from "./broadcasts";
import type { Site } from "@/lib/site-url.server";
import type { ChannelMessage } from "@/lib/letters/channels.server";
import type { Attachment } from "@/lib/server/outside-services/postmark.server";

/** Where an email's unsubscribe links go: the contact preferences page at its foot, and the one click in its headers. */
export type UnsubscribeLinks = { settings: string; oneClick: string };

/** A copy's own unsubscribe links, by its token, at its organisation's `site`. */
export const copyLinks = (site: Site, token: string): UnsubscribeLinks => ({
  settings: site.url(`/contact-preferences/m/${token}`).toString(),
  oneClick: site.url(`/api/unsubscribe/${token}`).toString(),
});

/**
 * A test copy's links, which change nothing: the contact preferences page
 * itself, where anyone asks for a link of their own, and a one click whose
 * token is no copy's, so it unsubscribes no one.
 */
export const testLinks = (site: Site): UnsubscribeLinks => ({
  settings: site.url("/contact-preferences").toString(),
  oneClick: site.url("/api/unsubscribe/test-copy").toString(),
});

/** An event someone is going to, as an event message's foot names it: its name, and its page on Luma. */
export type GoingEvent = { name: string; url: string };

/** Events by ID, as an event message's foot names them, soonest first: `luma_events.url` is the end of its page's address. */
export async function goingEvents(ids: string[]): Promise<(GoingEvent & { id: string })[]> {
  return query<GoingEvent & { id: string }>(
    "SELECT id, name, 'https://luma.com/' || url AS url FROM luma_events WHERE id = ANY($1) ORDER BY start_at, id",
    [ids],
  );
}

/** Names as a list in words: "A", "A and B", "A, B and C". */
function inWords(names: string[]): string {
  const last = names[names.length - 1];
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} ${emailSettingsCopy.listAnd} ${last}` : last;
}

/**
 * An email's foot, plain and as HTML: for a broadcast under a consent list,
 * that they said `organisation` could email them; for an event message, the
 * events they're `going` to, each with its page on Luma, where cancelling
 * stops these, with no link of ours, as cancelling is what stops them. Then
 * the organisation's postal address, where it gives one.
 */
function footerOf(
  organisation: Organisation,
  links: UnsubscribeLinks,
  going: GoingEvent[] | undefined,
): { text: string; html: string } {
  const why = whyFooter(organisation.name, links, going);
  const { postalAddress } = organisation.email;
  if (!postalAddress) return why;
  const address = emailSettingsCopy.postalAddress(organisation.name, postalAddress);
  return { text: `${why.text}\n\n${address}`, html: `${why.html}<br><br>${escapeHtml(address)}` };
}

/** Why the email came, at its foot: as footerOf() says. */
function whyFooter(
  name: string,
  links: UnsubscribeLinks,
  going: GoingEvent[] | undefined,
): { text: string; html: string } {
  const { footer, goingFooter } = emailSettingsCopy;
  if (!going) return { text: footer.text(name, links.settings), html: footer.html(name, links.settings) };
  return {
    text: goingFooter.text(
      inWords(going.map((event) => goingFooter.eventText(event.name, event.url))),
      going.length > 1,
    ),
    html: goingFooter.html(
      inWords(going.map((event) => `<a href="${escapeHtml(event.url)}">${escapeHtml(event.name)}</a>`)),
      going.length > 1,
    ),
  };
}

/**
 * A broadcast's email as one person gets it, from `organisation`: its
 * words for them and its files, from its sender, with its unsubscribe links
 * and the organisation's postal address at its foot, and the links in its
 * headers. An event message's foot has no link: it names the events they're
 * `going` to, one at least (footerOf).
 */
export function broadcastEmail(
  organisation: Organisation,
  broadcast: { subject: string; body: unknown; sentFrom: string; fromName: string },
  to: { address: string; values: MailingRecipientValues & { name: string | null } },
  links: UnsubscribeLinks,
  attachments: Attachment[],
  going?: GoingEvent[],
): ChannelMessage {
  const body = bodyFor(checkMailingDoc(broadcast.body)!, to.values);
  const { html, text } = emailFor({ subject: broadcast.subject, body }, to.values);
  const footer = footerOf(organisation, links, going);
  return {
    from: { name: broadcast.fromName, address: broadcast.sentFrom },
    to: { name: to.values.name, address: to.address },
    subject: broadcast.subject,
    text: `${text}\n\n--\n${footer.text}`,
    html: `${html}<hr><p style="font-size:13px;color:#666">${footer.html}</p>`,
    attachments,
    headers: [
      { Name: "List-Unsubscribe", Value: `<${links.oneClick}>` },
      { Name: "List-Unsubscribe-Post", Value: "List-Unsubscribe=One-Click" },
    ],
  };
}
