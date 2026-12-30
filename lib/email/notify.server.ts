import { staffHref } from "@/lib/staff-links";
import "server-only";
import { query } from "@/lib/server/db.server";
import {
  ABOUT,
  ABOUT_COUNT,
  aboutParameters,
  columns,
  countOf,
  EACH,
  ended,
  SELECT_OPEN,
  wordsOf,
  type About,
  type Facts,
  type NotificationWords,
  type OpenKind,
  type OpenNotification,
} from "@/lib/notifications/records.server";
import { emailCopy } from "./copy";
import { gmailMessageLink } from "@/lib/gmail-links";
import { escapeHtml, plainAsHtml } from "./plain-email-html";
import { emailNotification } from "./notifications.server";
import { currentSite, type Site } from "@/lib/site-url.server";

// Opening a notification (lib/notifications/records.server.ts), which emails
// it once to those it's for. A feature opens one with notify() and ends it
// with ended(); the job that sweeps for the organisation (sweeperOf() in
// lib/import-runs.ts) lets each kind end those no longer true, then sends
// what failed to go (sweepNotifications).

/**
 * A notification's email: its title as the subject, with how many things
 * it counts after it for a kind that counts them, as a strip's pill says;
 * then its detail, any extra lines, a line for each email it's about with
 * its link in Gmail, and its button's link, on `site`, if it has one; and at its foot, under a signature's "-- ", a link to where you change
 * what you're emailed about. In the text, each link follows its words; in
 * the HTML, the words are the link, and the foot is small and grey, under a
 * line.
 */
function emailOf(
  words: NotificationWords,
  count: number | undefined,
  site: Site,
): { subject: string; text: string; html: string } {
  const link = words.href && (words.href.startsWith("/") ? site.url(words.href).href : words.href);
  const settings = site.url(`${staffHref.me}#notifications`).href;
  const lines = [
    ...(words.extra ?? []),
    ...(words.links ?? []).map((path) => site.url(path).href),
    ...(words.messages ?? []).map((m) =>
      emailCopy.notificationMessage(m.words, gmailMessageLink(m.account, m.gmailMessageId)),
    ),
    ...(words.more ? [words.more] : []),
  ];
  const extra = lines.length ? ["", ...lines] : [];
  return {
    subject: count === undefined ? words.title : emailCopy.notificationCount(words.title, count),
    text: [
      words.detail,
      ...extra,
      ...(link ? ["", `${words.action}: ${link}`] : []),
      "",
      "-- ",
      `${emailCopy.notificationFooter}: ${settings}`,
    ].join("\n"),
    html: [
      plainAsHtml([words.detail, ...extra].join("\n")),
      ...(link ? [`<p><a href="${escapeHtml(link)}">${escapeHtml(words.action)}</a></p>`] : []),
      `<hr style="border:0;border-top:1px solid #dddddd">`,
      `<p style="color:#666666;font-size:13px"><a href="${escapeHtml(settings)}" style="color:#666666">${escapeHtml(emailCopy.notificationFooter)}</a></p>`,
    ].join("\n"),
  };
}

/**
 * Who the notification $1 is emailed to: those whose it is, but those who
 * asked not to be emailed about its part.
 */
const EMAIL_TO = `SELECT DISTINCT each.email FROM notifications n CROSS JOIN LATERAL (${EACH}) each
  WHERE n.id = $1 AND NOT EXISTS (SELECT 1 FROM not_emailed x WHERE x.email = each.email AND x.part = each.part)
  ORDER BY each.email`;

/**
 * How a notification is emailed: by default, once, when it opens. `quiet`
 * opens it without an email, as an error past the hour's limit does, and
 * leaves one open as it is;
 * `again` emails one already open once more, to everyone it's for now, as
 * an error that goes on happening is each day.
 */
type Sending = { quiet?: boolean; again?: boolean };

/**
 * Opens a notification of `open`'s kind about `about`, with `facts`, and
 * emails it to those it goes to (EMAIL_TO). One open already takes the new
 * `facts`, and isn't sent again unless `sending` says so.
 */
export async function notify(open: OpenKind, about: About, facts: Facts, sending: Sending = {}): Promise<void> {
  // After the kind, columns()'s values, the job's last; then the facts, and whether it's quiet.
  const job = `$${2 + ABOUT_COUNT}`;
  const factsAt = `$${3 + ABOUT_COUNT}`;
  const quiet = `$${4 + ABOUT_COUNT}`;
  const [notification] = await query<OpenNotification & { opened: boolean }>(
    `INSERT INTO notifications AS n (kind, ${ABOUT}, facts)
     VALUES ($1, ${aboutParameters(2).slice(0, -1).join(", ")},
       ${factsAt}::jsonb || CASE WHEN ${job}::text IS NULL THEN '{}' ELSE jsonb_build_object('job', ${job}::text) END)
     ON CONFLICT (org_id, kind, ${ABOUT}, (facts ->> 'job'))
       WHERE ended_at IS NULL
       DO UPDATE SET facts = CASE WHEN ${quiet} THEN n.facts ELSE EXCLUDED.facts END
     RETURNING ${SELECT_OPEN}, xmax = 0 AS opened`,
    [open.kind, ...columns(about), facts, !!sending.quiet],
  );
  if (sending.quiet || !(notification.opened || sending.again)) return;
  const recipients = (await query<{ email: string }>(EMAIL_TO, [notification.id])).map((row) => row.email);
  await query(
    `INSERT INTO notification_sends (notification_id, channel, recipient) SELECT $1, 'email', unnest($2::text[])
     ON CONFLICT (notification_id, channel, recipient) DO UPDATE SET sent_at = NULL`,
    [notification.id, recipients],
  );
  await send(open, notification);
}

/**
 * Opens a notification of `open`'s kind about `about` afresh, ending the one
 * open, so each time it happens is emailed: a template's new decision, a
 * broadcast giving up again, a new alert from WhatsApp.
 */
export async function notifyAfresh(open: OpenKind, about: About, facts: Facts): Promise<void> {
  await ended(open.kind, about);
  await notify(open, about, facts);
}

/**
 * Makes the notifications of `open`'s kind about mailings or campaigns
 * `counted`, and no others: opens or updates one for each, with how many
 * replies wait, and ends those of mailings or campaigns not among them. For
 * a kind counted afresh each time, such as a mailing's, a campaign's or a
 * broadcast's replies.
 */
export async function countedReplies(
  open: OpenKind,
  counted: ({ mailingId: number; replies: number } | { campaignSlug: string; replies: number })[],
): Promise<void> {
  const aboutOf = (one: { mailingId: number } | { campaignSlug: string }): About =>
    "mailingId" in one ? { mailing: one.mailingId } : { campaign: one.campaignSlug };
  for (const one of counted) await notify(open, aboutOf(one), { replies: one.replies });
  const gone = await query<{ mailingId: number | null; campaignSlug: string | null }>(
    `SELECT mailing_id::int AS "mailingId", campaign_slug AS "campaignSlug" FROM notifications
     WHERE kind = $1 AND ended_at IS NULL
       AND ((mailing_id IS NOT NULL AND NOT mailing_id = ANY($2::bigint[]))
         OR (campaign_slug IS NOT NULL AND NOT campaign_slug = ANY($3::text[])))
     ORDER BY id`,
    [
      open.kind,
      counted.flatMap((one) => ("mailingId" in one ? [one.mailingId] : [])),
      counted.flatMap((one) => ("campaignSlug" in one ? [one.campaignSlug] : [])),
    ],
  );
  for (const { mailingId, campaignSlug } of gone) {
    await ended(open.kind, mailingId === null ? { campaign: campaignSlug! } : { mailing: mailingId });
  }
}

/**
 * Emails an open notification to the staff it hasn't reached yet, in one
 * email. Each is marked sent once it's gone.
 */
async function send(open: OpenKind, notification: OpenNotification): Promise<void> {
  const rows = await query<{ recipient: string }>(
    `SELECT recipient FROM notification_sends WHERE notification_id = $1 AND channel = 'email' AND sent_at IS NULL
     ORDER BY recipient`,
    [notification.id],
  );
  if (!rows.length) return;
  const words = await wordsOf(open, notification);
  if (!words) return;
  const message = emailOf(words, countOf(open.kind, notification.facts), await currentSite());
  const to = rows.map((row) => row.recipient);
  if (!(await emailNotification(message, to))) return;
  await query(
    `UPDATE notification_sends SET sent_at = now()
     WHERE notification_id = $1 AND channel = 'email' AND sent_at IS NULL AND recipient = ANY($2::text[])`,
    [notification.id, to],
  );
}

/**
 * For each of `kinds`, has it end the notifications open that are no
 * longer true, then sends again those left whose email failed.
 */
export async function sweepNotifications(kinds: readonly OpenKind[]): Promise<void> {
  for (const open of kinds) {
    const all = await query<OpenNotification>(
      `SELECT ${SELECT_OPEN} FROM notifications n WHERE n.kind = $1 AND n.ended_at IS NULL ORDER BY n.id`,
      [open.kind],
    );
    await open.sweep(all);
    const unsent = await query<OpenNotification>(
      `SELECT ${SELECT_OPEN} FROM notifications n WHERE n.kind = $1 AND n.ended_at IS NULL
         AND EXISTS (SELECT 1 FROM notification_sends s WHERE s.notification_id = n.id AND s.sent_at IS NULL)
       ORDER BY n.id`,
      [open.kind],
    );
    for (const notification of unsent) await send(open, notification);
  }
}
