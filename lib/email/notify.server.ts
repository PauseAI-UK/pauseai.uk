import "server-only";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import type { StaffPageId } from "@/lib/staff-sections";
import { NOTIFICATION_KINDS, type NotificationKindName, type Waiting } from "./notification-kinds";
import { notifyStaff } from "./notifications.server";

// Notifications: something that needs staff, kept as a row until it's no
// longer true, shown on its page and counted in the sidebar, and emailed
// once to the people it's for. A feature opens one with notify() and ends
// it with ended(); the scheduled sending lets each kind end those no longer
// true, then sends what failed to go (sweepNotifications).

/** What a notification is about: a blocked address, or a mailing. */
type About = { blockedAddress: string } | { mailing: number };

/** What a notification's words need that no table holds: counts. */
type Facts = { replies?: number };

/** An open notification, as a kind's code reads it. */
export type OpenNotification = { id: number; blockedAddress: string | null; mailingId: number | null; facts: Facts };

/** What a feature gives for a kind it opens: its email, and how the sweep ends those no longer true. */
export type OpenKind = {
  kind: NotificationKindName;
  /** Its email, linking to the site `request` came to. */
  message: (open: OpenNotification, request: Request | undefined) => Promise<{ subject: string; text: string }>;
  /** Ends those of `open` no longer true, and may open or update others. */
  sweep: (open: OpenNotification[], request: Request | undefined) => Promise<void>;
};

/** The columns `about` sets: the blocked address, and the mailing. */
const columns = (about: About): [string | null, number | null] => [
  "blockedAddress" in about ? about.blockedAddress : null,
  "mailing" in about ? about.mailing : null,
];

/**
 * The letters in `from`, mailings' or supporters', held for the address of
 * the notification `n`: waiting for it to work, refused, or bounced from it.
 */
const held = (from: string) => `${from} JOIN letters l USING (id) JOIN notable_people np ON np.id = l.notable_person_id
  WHERE lower(np.email) = n.blocked_address AND l.status IN ('queued', 'scheduled', 'not_sent', 'bounced')`;

/**
 * The staff whose the notification `n` is: the watchers of its mailing, and
 * of each mailing or campaign with letters held for its address.
 */
const WHOSE = `SELECT w.email FROM watchers w
  WHERE w.mailing_id = n.mailing_id
     OR w.mailing_id IN (SELECT p.mailing_id FROM ${held("letters_from_pauseai p")})
     OR w.campaign_slug IN (SELECT s.campaign FROM ${held("letters_from_supporters s")})`;

const SELECT_OPEN = `n.id::int AS id, n.blocked_address AS "blockedAddress", n.mailing_id::int AS "mailingId", n.facts`;

/**
 * Opens a notification of `open`'s kind about `about`, with `facts`, and
 * emails it to the notification inbox, copied to the staff it's for,
 * linking to the site `request` came to. One open already takes the new
 * `facts`, and isn't sent again.
 */
export async function notify(open: OpenKind, about: About, facts: Facts, request: Request | undefined): Promise<void> {
  const [notification] = await query<OpenNotification & { opened: boolean }>(
    `INSERT INTO notifications AS n (kind, blocked_address, mailing_id, facts) VALUES ($1, $2, $3, $4)
     ON CONFLICT (kind, blocked_address, mailing_id) WHERE ended_at IS NULL DO UPDATE SET facts = EXCLUDED.facts
     RETURNING ${SELECT_OPEN}, xmax = 0 AS opened`,
    [open.kind, ...columns(about), facts],
  );
  if (!notification.opened) return;
  const whose = await query<{ email: string }>(
    `SELECT DISTINCT whose.email FROM notifications n, LATERAL (${WHOSE}) whose WHERE n.id = $1 ORDER BY whose.email`,
    [notification.id],
  );
  const recipients = [config.notificationInbox, ...whose.map((row) => row.email)].filter((to): to is string => !!to);
  await query(
    `INSERT INTO notification_sends (notification_id, channel, recipient) SELECT $1, 'email', unnest($2::text[])`,
    [notification.id, recipients],
  );
  await send(open, notification, request);
}

/** Ends the notification of `kind` open about `about`, if there is one, as done. */
export async function ended(kind: NotificationKindName, about: About): Promise<void> {
  await query(
    `UPDATE notifications SET ended_at = now(), ended_how = 'done'
     WHERE kind = $1 AND ended_at IS NULL AND blocked_address IS NOT DISTINCT FROM $2 AND mailing_id IS NOT DISTINCT FROM $3`,
    [kind, ...columns(about)],
  );
}

/**
 * Makes the notifications of `open`'s kind about mailings `counted`, and no
 * others: opens or updates one for each, with how many replies wait, and
 * ends those of mailings not among them. For a kind counted afresh each
 * time, such as a mailing's or a broadcast's replies.
 */
export async function countedReplies(
  open: OpenKind,
  counted: { mailingId: number; replies: number }[],
  request: Request | undefined,
): Promise<void> {
  for (const { mailingId, replies } of counted) {
    await notify(open, { mailing: mailingId }, { replies }, request);
  }
  const gone = await query<{ mailingId: number }>(
    `SELECT mailing_id::int AS "mailingId" FROM notifications
     WHERE kind = $1 AND ended_at IS NULL AND mailing_id <> ALL($2::bigint[]) ORDER BY mailing_id`,
    [open.kind, counted.map((mailing) => mailing.mailingId)],
  );
  for (const { mailingId } of gone) await ended(open.kind, { mailing: mailingId });
}

/**
 * Emails an open notification to everyone it hasn't reached: the
 * notification inbox, and the staff it's for on Cc. Each is marked sent
 * once it's gone.
 */
async function send(open: OpenKind, notification: OpenNotification, request: Request | undefined): Promise<void> {
  const rows = await query<{ recipient: string }>(
    `SELECT recipient FROM notification_sends WHERE notification_id = $1 AND channel = 'email' AND sent_at IS NULL
     ORDER BY recipient`,
    [notification.id],
  );
  const cc = rows.map((row) => row.recipient).filter((recipient) => recipient !== config.notificationInbox);
  const { subject, text } = await open.message(notification, request);
  if (!(await notifyStaff(subject, text, null, "staff-alert", cc))) return;
  await query(
    "UPDATE notification_sends SET sent_at = now() WHERE notification_id = $1 AND channel = 'email' AND sent_at IS NULL",
    [notification.id],
  );
}

/**
 * For each of `kinds`, has it end the notifications open that are no
 * longer true, then sends again those left whose email failed.
 */
export async function sweepNotifications(kinds: OpenKind[], request: Request | undefined): Promise<void> {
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
const OPEN_FOR = `SELECT n.kind, coalesce(n.blocked_address, n.mailing_id::text) AS about, n.facts,
    EXISTS (SELECT 1 FROM (${WHOSE}) whose WHERE whose.email = $1) AS yours
  FROM notifications n WHERE n.ended_at IS NULL AND n.kind = ANY($2::text[])`;

/** Each kind, the page it waits on, and the fact that says how many things it counts, if not one. */
const PAGES = `(VALUES ${Object.entries(NOTIFICATION_KINDS)
  .map(
    ([kind, declared]) => `('${kind}', '${declared.page}', ${"counts" in declared ? `'${declared.counts}'` : "NULL"})`,
  )
  .join(", ")}) k (kind, page, counts)`;

/**
 * How many things wait on each page, for the sidebar: `email`'s, and
 * everyone else's. A notification counts as many as its kind's count
 * says, 2 replies as 2, or else one.
 */
export async function waitingByPage(email: string): Promise<Partial<Record<StaffPageId, Waiting>>> {
  const rows = await query<{ page: StaffPageId; yours: number; others: number }>(
    `SELECT k.page,
       coalesce(sum(coalesce((n.facts ->> k.counts)::int, 1)) FILTER (WHERE n.yours), 0)::int AS yours,
       coalesce(sum(coalesce((n.facts ->> k.counts)::int, 1)) FILTER (WHERE NOT n.yours), 0)::int AS others
     FROM (${OPEN_FOR}) n JOIN ${PAGES} USING (kind) GROUP BY k.page ORDER BY k.page`,
    [email, Object.keys(NOTIFICATION_KINDS)],
  );
  return Object.fromEntries(rows.map(({ page, yours, others }) => [page, { yours, others }]));
}

/**
 * What each notification of `kind` open is about, its blocked address or
 * mailing as text, and whose it is: `email`'s, or someone else's.
 */
export async function waitingOf(
  kind: NotificationKindName,
  email: string,
): Promise<Record<string, "yours" | "others">> {
  const rows = await query<{ about: string; yours: boolean }>(
    `SELECT about, yours FROM (${OPEN_FOR}) n ORDER BY about`,
    [email, [kind]],
  );
  return Object.fromEntries(rows.map((row) => [row.about, row.yours ? "yours" : "others"]));
}
