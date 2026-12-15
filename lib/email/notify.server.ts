import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import type { Organisation } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import type { ImportJob } from "@/lib/import-runs";
import { canOpenSql, type StaffPartId } from "@/lib/staff-sections";
import {
  NOTIFICATION_KINDS,
  type NotificationKind,
  type NotificationKindName,
  type NotificationPart,
  type RecordStripKind,
  type StripKindOn,
  type Waiting,
} from "./notification-kinds";
import { emailCopy } from "./copy";
import { gmailMessageLink } from "./gmail-links";
import { escapeHtml, plainAsHtml } from "./plain-email-html";
import { emailNotification, staffLink } from "./notifications.server";
import type { WatchReason, Watched } from "./watchers";

// Notifications: something that needs staff, kept as a row until it's no
// longer true, shown on its page and counted in the sidebar, and emailed
// once to the people it's for, by who chose All for its part and who
// asked not to be emailed about it (lib/accounts/deals-with.server.ts). A
// feature opens one with notify() and ends
// it with ended(); the job that sweeps for the organisation (sweeperOf() in
// lib/import-runs.ts) lets each kind end those no longer true, then sends
// what failed to go (sweepNotifications).

/**
 * What a notification can be about, each once: a blocked address, a mailing,
 * an event on Luma, a staff account's Gmail, a WhatsApp template, an error
 * seen on the site, a campaign or a conference. Each is a column of
 * `notifications`, with its type and the name a kind's code reads it by
 * (OpenNotification). `About`, the columns a notification is written and
 * found by, and what's read back are all made from this list, and a test
 * compares it with the database's `notifications_about_one` check and
 * `notifications_open` index. A job is a fact, not a column.
 */
export const ABOUTS = [
  { key: "blockedAddress", column: "blocked_address", type: "text", read: "blockedAddress" },
  { key: "mailing", column: "mailing_id", type: "bigint", read: "mailingId" },
  { key: "lumaEvent", column: "luma_event_id", type: "text", read: "lumaEventId" },
  { key: "gmailAccount", column: "gmail_account", type: "text", read: "gmailAccount" },
  { key: "template", column: "template_id", type: "bigint", read: "templateId" },
  { key: "error", column: "error_id", type: "bigint", read: "errorId" },
  { key: "campaign", column: "campaign_slug", type: "text", read: "campaignSlug" },
  { key: "conference", column: "conference_id", type: "bigint", read: "conferenceId" },
] as const;

type AboutColumn = (typeof ABOUTS)[number];

/** A column's values in TypeScript, by its SQL type. */
type ValueOf<Type extends AboutColumn["type"]> = Type extends "bigint" ? number : string;

/**
 * What a notification is about: one of ABOUTS, a job, or nothing, for a kind
 * open once, such as WhatsApp's alerts.
 */
export type About =
  | {
      [Column in AboutColumn as Column["key"]]: { [Key in Column["key"]]: ValueOf<Column["type"]> };
    }[AboutColumn["key"]]
  | { job: ImportJob }
  | { nothing: true };

/** Something WhatsApp says of our number, a template's quality or our account: which field, and what it said. */
export type WhatsAppAlert = { field: string; value: Record<string, unknown> };

/**
 * What a notification holds that no table does: a job's name, counts, IDs
 * and codes, never a person's name or address. `variant` is the template's
 * variant WhatsApp decided on; `happenings`, how many times an error happened
 * since it was last emailed; `said`, what a broadcast's sender last said.
 */
type Facts = {
  job?: ImportJob;
  replies?: number;
  finds?: number;
  messages?: number;
  variant?: number;
  texts?: number;
  people?: number;
  happenings?: number;
  said?: string;
  /** WhatsApp's quality score for a template, as it gives it: YELLOW or RED. */
  quality?: string;
  alert?: WhatsAppAlert;
};

/** An open notification, as a kind's code reads it: each of ABOUTS by its `read` name, null but for the one it's about. */
export type OpenNotification = { id: number } & {
  [Column in AboutColumn as Column["read"]]: ValueOf<Column["type"]> | null;
} & { facts: Facts };

/**
 * An email a notification is about, in a shared mailbox: what it is, in
 * words, and where it is in Gmail; with `readAgain`, one of the letters
 * inbox that its strip offers to read again.
 */
export type NotificationMessage = { words: string; account: string; gmailMessageId: string; readAgain?: boolean };

/**
 * A notification's words, the same wherever it shows: its title, one line
 * of detail (what it is, or how it clears), and either its button, by its
 * label and where it goes, a staff page's path or a page elsewhere, such as
 * an event on Luma, or the emails it's about, each with its link in Gmail,
 * which no page lists, so its strip lists them as its email does, and
 * `more` after them when there are more than it lists. `extra`
 * is lines only the email carries, as the button's page shows them anyway:
 * an error's text, a list of finds, a second link on a line of its own.
 */
export type NotificationWords = { title: string; detail: string; extra?: string[] } & (
  | { action: string; href: string; messages?: never; more?: never }
  | { messages: NotificationMessage[]; more?: string; action?: never; href?: never }
);

/**
 * What a feature gives for a kind it opens: what its words need, looked up
 * by what it's about (notification-lookups.server.ts); the words, from its
 * copy; and how the sweep ends those no longer true.
 */
export type OpenKind<Thing = unknown, Name extends NotificationKindName = NotificationKindName> = {
  kind: Name;
  /** What the words need, or null for one no longer true, which the sweep hasn't ended yet. */
  look(open: OpenNotification): Promise<Thing | null | undefined>;
  /** Its words, or null for one no longer true, its dates and times as `organisation`, whose notification it is, writes them. */
  words(thing: Thing, facts: Facts, organisation: Organisation): NotificationWords | null;
  /** Ends those of `open` no longer true, and may open or update others. */
  sweep: (open: OpenNotification[], request: Request | undefined) => Promise<void>;
};

/** A kind, with what its lookup finds as what its words take, known by its name. */
export const defineKind = <Thing, Name extends NotificationKindName>(
  kind: OpenKind<Thing, Name>,
): OpenKind<unknown, Name> => kind;

/**
 * A sweep that ends each open notification of `kind` that `look` finds
 * nothing for, `about` saying what it's about: for a kind whose lookup
 * comes back null once it's no longer true.
 */
export const endWhenGone =
  (kind: NotificationKindName, look: OpenKind["look"], about: (open: OpenNotification) => About) =>
  async (open: OpenNotification[]): Promise<void> => {
    for (const notification of open) {
      if (!(await look(notification))) await ended(kind, about(notification));
    }
  };

/** The words of `notification`, of `open`'s kind, or null for one no longer true. */
async function wordsOf(open: OpenKind, notification: OpenNotification): Promise<NotificationWords | null> {
  const thing = await open.look(notification);
  return thing ? open.words(thing, notification.facts, await currentOrganisation()) : null;
}

/**
 * A notification's email: its title as the subject, with how many things
 * it counts after it for a kind that counts them, as a strip's pill says;
 * then its detail, any extra lines, a line for each email it's about with
 * its link in Gmail, and its button's link, to the site `request` came to,
 * if it has one; and at its foot, under a signature's "-- ", a link to where you change
 * what you're emailed about. In the text, each link follows its words; in
 * the HTML, the words are the link, and the foot is small and grey, under a
 * line.
 */
function emailOf(
  words: NotificationWords,
  count: number | undefined,
  request: Request | undefined,
): { subject: string; text: string; html: string } {
  const link = words.href && (words.href.startsWith("/") ? staffLink(words.href, request) : words.href);
  const settings = staffLink("/staff/me#notifications", request);
  const lines = [
    ...(words.extra ?? []),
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

/** How many things a notification of `kind` counts, for a kind that counts them, as its facts say. */
function countOf(kind: NotificationKindName, facts: Facts): number | undefined {
  const declared: NotificationKind = NOTIFICATION_KINDS[kind];
  return declared.counts && facts[declared.counts];
}

/** The values `about` sets, one for each of ABOUTS, in its order, then the job, a fact. */
const columns = (about: About): (string | number | null)[] => [
  ...ABOUTS.map(({ key }) => (key in about ? (about as Record<string, string | number>)[key] : null)),
  "job" in about ? about.job : null,
];

/** The columns that say what a notification is about, as `columns()` gives their values. */
const ABOUT = ABOUTS.map(({ column }) => column).join(", ");

/** How many columns say what a notification is about: `columns()` gives one more, the job. */
const ABOUT_COUNT = ABOUTS.length;

/** The SQL parameters from `$first` for `columns()`'s values, the job's last, each cast to its type with `typed`. */
const aboutParameters = (first: number, typed = false): string[] => [
  ...ABOUTS.map(({ type }, at) => `$${first + at}${typed ? `::${type}` : ""}`),
  `$${first + ABOUT_COUNT}${typed ? "::text" : ""}`,
];

/**
 * The letters in `from`, mailings' or supporters', held for the address of
 * the notification `n`: waiting for it to work, refused, or bounced from it.
 */
const held = (from: string) => `${from} JOIN letters l USING (id) JOIN notable_people np ON np.id = l.notable_person_id
  WHERE np.email_lower = n.blocked_address AND l.status IN ('queued', 'scheduled', 'not_sent', 'bounced')`;

/**
 * Each kind, as a table `k`: the part it belongs to, "me" for one only ever
 * its owner's; and the fact that says how many things it counts, if not one.
 */
const KINDS = `(VALUES ${(Object.keys(NOTIFICATION_KINDS) as NotificationKindName[])
  .map((kind) => {
    const declared: NotificationKind = NOTIFICATION_KINDS[kind];
    return `('${kind}', '${declared.part}', ${declared.counts ? `'${declared.counts}'` : "NULL"})`;
  })
  .join(", ")}) k (kind, part, counts)`;

/**
 * The staff whose the notification `n` is, each as many times as they have
 * reasons, with the reason and its part: the watchers of its mailing,
 * campaign or conference, of the broadcasts on its template, of each mailing
 * or campaign with letters held for its address, each by why they started
 * watching and when; a person's own Gmail's account, with neither; and
 * those who chose All for its part, or for its section while the whole
 * section is ticked for them (lib/accounts/deals-with.ts). Only those who
 * can open its part, or for one only ever its owner's, the owner.
 */
const EACH = `SELECT each.*, k.part FROM ${KINDS} CROSS JOIN LATERAL (
    SELECT w.email, w.why, w.since
    FROM watchers w
    WHERE w.mailing_id = n.mailing_id
       OR w.campaign_slug = n.campaign_slug
       OR w.conference_id = n.conference_id
       OR w.mailing_id IN (SELECT t.id FROM mailings t WHERE t.template_id = n.template_id)
       OR w.mailing_id IN (SELECT p.mailing_id FROM ${held("letters_from_pauseai p")})
       OR w.campaign_slug IN (SELECT s.campaign FROM ${held("letters_from_supporters s")})
    UNION ALL SELECT n.gmail_account, NULL, NULL WHERE n.kind = 'gmail-disconnected'
    UNION ALL SELECT d.email, 'deals with', NULL FROM deals_with d JOIN staff_permissions a ON a.email = d.email
      WHERE d.part = k.part OR (d.part = split_part(k.part, '/', 1) AND d.part = ANY(a.permissions))
  ) each WHERE k.kind = n.kind
    AND CASE WHEN k.part = 'me' THEN each.email = n.gmail_account
      ELSE EXISTS (SELECT 1 FROM staff_permissions a WHERE a.email = each.email AND ${canOpenSql("a.permissions", "k.part")}) END`;

/**
 * The staff whose the notification `n` is, once each, with why: the reason
 * they've had longest, a watcher's before dealing with it.
 */
const WHO = `SELECT DISTINCT ON (email) email, why, since, part FROM (${EACH}) each ORDER BY email, since NULLS LAST`;

/**
 * Who the notification $1 is emailed to: those whose it is, but those who
 * asked not to be emailed about its part.
 */
const EMAIL_TO = `SELECT DISTINCT each.email FROM notifications n CROSS JOIN LATERAL (${EACH}) each
  WHERE n.id = $1 AND NOT EXISTS (SELECT 1 FROM not_emailed x WHERE x.email = each.email AND x.part = each.part)
  ORDER BY each.email`;

/** The staff whose the notification `n` is. */
const WHOSE = `SELECT each.email FROM (${EACH}) each`;

/** What's read back of a notification `n`, as OpenNotification has it. */
const SELECT_OPEN = `n.id::int AS id, ${ABOUTS.map(
  ({ column, type, read }) => `n.${column}${type === "bigint" ? "::int" : ""} AS "${read}"`,
).join(", ")}, n.facts`;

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
 * emails it to those it goes to (EMAIL_TO), linking to the site `request`
 * came to. One open already takes the new
 * `facts`, and isn't sent again unless `sending` says so.
 */
export async function notify(
  open: OpenKind,
  about: About,
  facts: Facts,
  request: Request | undefined,
  sending: Sending = {},
): Promise<void> {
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
  await send(open, notification, request);
}

/** Ends the notification of `kind` open about `about`, if there is one, as done. */
export async function ended(kind: NotificationKindName, about: About): Promise<void> {
  await query(
    `UPDATE notifications SET ended_at = now(), ended_how = 'done'
     WHERE kind = $1 AND ended_at IS NULL
       AND ${ABOUTS.map(({ column }, at) => `${column} IS NOT DISTINCT FROM $${2 + at}`).join(" AND ")}
       AND facts ->> 'job' IS NOT DISTINCT FROM $${2 + ABOUT_COUNT}`,
    [kind, ...columns(about)],
  );
}

/**
 * Opens a notification of `open`'s kind about `about` afresh, ending the one
 * open, so each time it happens is emailed: a template's new decision, a
 * broadcast giving up again, a new alert from WhatsApp.
 */
export async function notifyAfresh(
  open: OpenKind,
  about: About,
  facts: Facts,
  request: Request | undefined,
): Promise<void> {
  await ended(open.kind, about);
  await notify(open, about, facts, request);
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
  request: Request | undefined,
): Promise<void> {
  const aboutOf = (one: { mailingId: number } | { campaignSlug: string }): About =>
    "mailingId" in one ? { mailing: one.mailingId } : { campaign: one.campaignSlug };
  for (const one of counted) await notify(open, aboutOf(one), { replies: one.replies }, request);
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
async function send(open: OpenKind, notification: OpenNotification, request: Request | undefined): Promise<void> {
  const rows = await query<{ recipient: string }>(
    `SELECT recipient FROM notification_sends WHERE notification_id = $1 AND channel = 'email' AND sent_at IS NULL
     ORDER BY recipient`,
    [notification.id],
  );
  if (!rows.length) return;
  const words = await wordsOf(open, notification);
  if (!words) return;
  const message = emailOf(words, countOf(open.kind, notification.facts), request);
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
export async function sweepNotifications(kinds: readonly OpenKind[], request: Request | undefined): Promise<void> {
  for (const open of kinds) {
    const all = await query<OpenNotification>(
      `SELECT ${SELECT_OPEN} FROM notifications n WHERE n.kind = $1 AND n.ended_at IS NULL ORDER BY n.id`,
      [open.kind],
    );
    await open.sweep(all, request);
    const unsent = await query<OpenNotification>(
      `SELECT ${SELECT_OPEN} FROM notifications n WHERE n.kind = $1 AND n.ended_at IS NULL
         AND EXISTS (SELECT 1 FROM notification_sends s WHERE s.notification_id = n.id AND s.sent_at IS NULL)
       ORDER BY n.id`,
      [open.kind],
    );
    for (const notification of unsent) await send(open, notification, request);
  }
}

/** Each open notification of the kinds the code knows, and whether it's `email`'s. */
const OPEN_FOR = `SELECT n.kind, n.facts,
    EXISTS (SELECT 1 FROM (${WHOSE}) whose WHERE whose.email = $1) AS yours
  FROM notifications n WHERE n.ended_at IS NULL AND n.kind = ANY($2::text[])`;

/**
 * How many things wait in each part, for the sidebar: `email`'s, and
 * everyone else's. A notification counts as many as its kind's count
 * says, 2 letters with replies to check as 2, or else one.
 */
export async function waitingByPart(email: string): Promise<Partial<Record<NotificationPart, Waiting>>> {
  const rows = await query<{ part: NotificationPart; yours: number; others: number }>(
    `SELECT k.part,
       coalesce(sum(coalesce((n.facts ->> k.counts)::int, 1)) FILTER (WHERE n.yours), 0)::int AS yours,
       coalesce(sum(coalesce((n.facts ->> k.counts)::int, 1)) FILTER (WHERE NOT n.yours), 0)::int AS others
     FROM (${OPEN_FOR}) n JOIN ${KINDS} USING (kind) GROUP BY k.part ORDER BY k.part`,
    [email, Object.keys(NOTIFICATION_KINDS)],
  );
  return Object.fromEntries(rows.map(({ part, yours, others }) => [part, { yours, others }]));
}

/**
 * One of those a notification is for: their address, and why: they watch
 * it, they chose All for its part, which `part` names, or with neither,
 * it's their own Gmail.
 */
export type ForWhom = { email: string; why: WatchReason | "deals with" | null; part?: NotificationPart | null };

/** A notification's strip, as its page shows it. */
export type NotificationStrip = {
  id: number;
  title: string;
  detail: string;
  /** Its button's label and where it goes, for one with a button. */
  action?: string;
  href?: string;
  /** The emails it's about, for one without. */
  messages?: NotificationMessage[];
  /** After them, when there are more than it lists: how many more. */
  more?: string;
  /** Its kind's colour: red for something broken or stopped, amber to decide or look into, blue to check. */
  tone: NotificationKind["tone"];
  /** Whether it's the viewer's. */
  yours: boolean;
  /** How many things it counts, as the sidebar does: 2 letters with replies to check as 2, or else one. */
  count: number;
  /** Those it's for, the viewer first, then who started watching first. */
  people: ForWhom[];
  /** News, which has Dismiss. */
  news: boolean;
  /**
   * For one of a kind a watcher gets, about a mailing, broadcast, campaign or conference:
   * what it's about, and whether the viewer watches it, for Watch or Stop
   * watching beside those it's for.
   */
  watch?: { about: StripWatched; watching: boolean };
};

/** What a strip can be about that's watched: a mailing or broadcast, a campaign, or a conference. */
export type StripWatched = Watched;

/** The mailing, broadcast, campaign or conference notification `open` is about, if it's about one. */
function watchedOf(
  open: Pick<OpenNotification, "mailingId" | "campaignSlug" | "conferenceId">,
): StripWatched | undefined {
  if (open.mailingId !== null) return { mailing: open.mailingId };
  if (open.campaignSlug !== null) return { campaign: open.campaignSlug };
  if (open.conferenceId !== null) return { conference: open.conferenceId };
  return undefined;
}

/** The columns that say what a notification is about, and its job, each cast to its type, to compare with `columns()`'s values from $3. */
const ABOUT_ROW = `ROW(${aboutParameters(3, true).join(", ")})`;

/**
 * Which notifications' strips a staff page's frame shows (Page, PageStrips):
 * those of `kinds`, and on a record's page, only those `about` it.
 */
export type StripsShown = { kinds: readonly OpenKind[]; about?: About };

/** The kinds of `Wanted` that `Named` leaves out, as a type error that names them, or nothing. */
type EveryOne<Wanted, Named> = [Exclude<Wanted, Named>] extends [never] ? unknown : { missing: Exclude<Wanted, Named> };

/**
 * The strips at the top of `page`: of each kind whose strips show there
 * (StripKindOn in notification-kinds.ts), every one named once. A kind
 * left out, or another page's, is a type error, so a page can't drop one.
 */
export function stripsOnPage<
  Page extends NotificationPart,
  const Kinds extends readonly OpenKind<unknown, StripKindOn<Page>>[],
>(page: Page, kinds: Kinds & EveryOne<StripKindOn<Page>, Kinds[number]["kind"]>): StripsShown & { page: Page } {
  return { page, kinds };
}

/** The strips on the page of what `about` names, such as a conference: of `kinds`, those whose strips show there too. */
export function stripsOnRecord(about: About, kinds: readonly OpenKind<unknown, RecordStripKind>[]): StripsShown {
  return { kinds, about };
}

/**
 * The strips of the notifications `shown` open now, `email`'s first,
 * then the oldest first, but those no longer true, which the sweep will end.
 */
export async function stripsOf({ kinds, about }: StripsShown, email: string): Promise<NotificationStrip[]> {
  const rows = await query<
    OpenNotification & { kind: NotificationKindName; yours: boolean; people: ForWhom[]; watching: boolean }
  >(
    `SELECT ${SELECT_OPEN}, n.kind, EXISTS (SELECT 1 FROM (${WHOSE}) whose WHERE whose.email = $1) AS yours,
       EXISTS (SELECT 1 FROM watchers w WHERE w.email = $1
         AND (w.mailing_id = n.mailing_id OR w.campaign_slug = n.campaign_slug
           OR w.conference_id = n.conference_id)) AS watching,
       (SELECT coalesce(json_agg(json_build_object('email', who.email, 'why', who.why, 'part', who.part)
         ORDER BY who.email = $1 DESC, who.since NULLS LAST, who.email), '[]')
        FROM (${WHO}) who) AS people
     FROM notifications n WHERE n.ended_at IS NULL AND n.kind = ANY($2::text[])
       ${about ? `AND ROW(${ABOUT}, n.facts ->> 'job') IS NOT DISTINCT FROM ${ABOUT_ROW}` : ""}
     ORDER BY yours DESC, n.opened_at, n.id`,
    [email, kinds.map((open) => open.kind), ...(about ? columns(about) : [])],
  );
  const strips = await Promise.all(
    rows.map(async (row): Promise<NotificationStrip[]> => {
      const open = kinds.find((one) => one.kind === row.kind)!;
      const declared: NotificationKind = NOTIFICATION_KINDS[row.kind];
      const words = await wordsOf(open, row);
      if (!words) return [];
      return [
        {
          id: row.id,
          title: words.title,
          detail: words.detail,
          ...(words.messages
            ? { messages: words.messages, ...(words.more && { more: words.more }) }
            : { action: words.action, href: words.href }),
          tone: declared.tone,
          yours: row.yours,
          count: countOf(row.kind, row.facts) ?? 1,
          people: row.people,
          news: declared.sort === "news",
          watch: declared.watched && watchedOf(row) && { about: watchedOf(row)!, watching: row.watching },
        },
      ];
    }),
  );
  return strips.flat();
}

/**
 * Ends news `id` for everyone, as dismissed by `by`, who `opens` its part.
 * Says whether it was open news they could dismiss.
 */
export async function dismiss(id: number, by: string, opens: (part: StaffPartId) => boolean): Promise<boolean> {
  const news = Object.entries(NOTIFICATION_KINDS).flatMap(([kind, declared]: [string, NotificationKind]) =>
    declared.sort === "news" && declared.part !== "me" && opens(declared.part) ? [kind] : [],
  );
  const dismissed = await query(
    `UPDATE notifications SET ended_at = now(), ended_how = 'dismissed', ended_by = $2
     WHERE id = $1 AND ended_at IS NULL AND kind = ANY($3::text[]) RETURNING 1`,
    [id, by.toLowerCase(), news],
  );
  return dismissed.length > 0;
}
