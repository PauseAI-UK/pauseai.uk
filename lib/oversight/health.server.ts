import "server-only";
import { providersOn, sqlList } from "@/lib/providers";
import { jobsOf, type ImportJob } from "@/lib/import-runs";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { query } from "@/lib/server/db.server";
import { SENDABLE } from "@/lib/letters/sendable";
import type { SendOutcome } from "@/lib/email/send-outcomes";
import {
  ANSWERED_WITHIN_DAYS,
  BROADCAST_ENOUGH,
  BROADCAST_QUIET_DAYS,
  EMAILS_FAILED_IN_A_ROW,
  type Found,
  goingWrong,
  type GroupFound,
  groupFound,
  checksOf,
  groupsOf,
  type HealthCheck,
  type HealthGroup,
  hoursBefore,
  lateJob,
  lettersQueueFound,
  MAILING_ENOUGH,
  MAILING_QUIET_DAYS,
  QUIET_LIMIT_HOURS,
  type RunSeen,
  RUNS_READ,
  sinceLast,
  TEXTS_FROM_HOURS,
  TEXTS_TO_HOURS,
  textsFound,
  type Unanswered,
  unansweredFound,
  WRONG_IN_A_ROW,
} from "./health";

// The health checks, which /api/health answers an outside monitor with
// (lib/oversight/health.ts has their groups and limits), for the
// organisation whose address it's asked at. Each reads what the site has
// recorded of its organisation's work and calls no outside service, so a
// monitor asking every few minutes costs a few small queries. None catches
// an error: with the database down a check throws, the route answers 500,
// and the monitor counts that as down, as it should.

/** The database answers. */
async function database(): Promise<Found> {
  await query("SELECT 1");
  return { status: "ok" };
}

/**
 * Every scheduled job that runs for the organisation has run when it was due (lateJob), and hasn't gone
 * wrong at its last few times (goingWrong), from each job's newest runs. A
 * run has gone wrong when it failed or recorded a red problem, one kept
 * without a colour among them (problemTone in lib/problems.ts). A run tried
 * again is left out, so its tries are one time, which went as the last did.
 */
async function jobs(now: Date): Promise<Found> {
  const own = jobsOf(await currentOrganisation());
  const rows = await query<RunSeen & { job: ImportJob }>(
    `SELECT j.job, r.at, r.wrong FROM unnest($1::text[]) AS j(job)
     CROSS JOIN LATERAL (
       SELECT at, id, (status = 'failed' OR EXISTS (
         SELECT 1 FROM jsonb_array_elements(problems) AS p WHERE coalesce(p->>'tone', 'red') = 'red'
       )) AS wrong FROM import_runs
       WHERE job = j.job AND NOT tried_again ORDER BY at DESC, id DESC LIMIT $2) r
     ORDER BY j.job, r.at DESC, r.id DESC`,
    [own, RUNS_READ],
  );
  const runsOf = (job: ImportJob) => rows.filter((row) => row.job === job);
  const late = own.flatMap((job) => lateJob(job, runsOf(job)[0], now) ?? []);
  const wrong = own.filter((job) => goingWrong(runsOf(job))).map((job) => ({ job, runs: WRONG_IN_A_ROW }));
  return { status: late.length || wrong.length ? "bad" : "ok", late, goingWrong: wrong };
}

/**
 * The newest emails the site tried to send didn't all fail. One refused
 * for a blocked address was never tried, and one imported from a mailbox
 * wasn't the site's to send.
 */
async function emailSending(): Promise<Found> {
  const newest = await query<{ outcome: SendOutcome }>(
    `SELECT outcome FROM sends s WHERE s.provider IN (${sqlList(providersOn("email"))}) AND s.outcome <> 'refused'
       AND NOT EXISTS (SELECT 1 FROM email_sends e WHERE e.send_id = s.id AND e.imported)
     ORDER BY s.at DESC, s.id DESC LIMIT $1`,
    [EMAILS_FAILED_IN_A_ROW],
  );
  const firstThatWent = newest.findIndex((send) => send.outcome !== "failed");
  const failedInARow = firstThatWent === -1 ? newest.length : firstThatWent;
  return { status: failedInARow === EMAILS_FAILED_IN_A_ROW ? "bad" : "ok", failedInARow };
}

/**
 * Most of the texts handed to their provider lately were delivered
 * (textsFound), whatever they were: a broadcast's copies, our answers to
 * replies, the waiting room's messages. Bad when the provider refuses our
 * texts, and when it has stopped telling the site which arrived.
 */
async function textSending(now: Date): Promise<Found> {
  const [{ handed, delivered }] = await query<{ handed: number; delivered: number }>(
    `SELECT count(*)::int AS handed,
       (count(*) FILTER (WHERE EXISTS (SELECT 1 FROM send_events e WHERE e.send_id = s.id AND e.kind = 'delivered')))::int
         AS delivered
     FROM sends s
     WHERE s.provider IN (${sqlList(providersOn("text"))}) AND s.outcome = 'sent' AND s.at > $1 AND s.at <= $2`,
    [hoursBefore(now, TEXTS_FROM_HOURS), hoursBefore(now, TEXTS_TO_HOURS)],
  );
  return textsFound(handed, delivered);
}

/**
 * The oldest letter the letters inbox can send hasn't waited too long
 * (lettersQueueFound): bad when the hourly run isn't sending them, as
 * when the inbox's Gmail is disconnected or at its limit.
 */
async function lettersQueue(now: Date): Promise<Found> {
  const [{ oldest }] = await query<{ oldest: Date | null }>(
    `SELECT min(l.created_at) AS oldest FROM letters l WHERE l.id IN (${SENDABLE})`,
  );
  return lettersQueueFound(oldest, now);
}

/** How long since the newest row by `lastSql`, a query of one `last` column, against the check's limit. */
async function quiet(check: keyof typeof QUIET_LIMIT_HOURS, lastSql: string, now: Date): Promise<Found> {
  const [{ last }] = await query<{ last: Date | null }>(lastSql);
  return sinceLast(last, QUIET_LIMIT_HOURS[check], now);
}

/**
 * The mailings to politicians that got nothing back: sent to enough, long
 * enough ago to have been answered, and with no reply from a politician's
 * side to any of their letters. An automatic reply isn't one (an
 * 'auto_reply' event names it, as in lib/letters/copy-states.ts).
 */
async function mailingReplies(now: Date): Promise<Found> {
  const unanswered = await query<Unanswered>(
    `WITH sent AS (
       SELECT p.mailing_id, min(l.sent_at) AS first, count(*) AS letters
       FROM letters_from_pauseai p JOIN letters l ON l.id = p.id WHERE l.sent_at IS NOT NULL GROUP BY p.mailing_id)
     SELECT s.mailing_id::int AS id, s.first AS sent FROM sent s
     WHERE s.first > $1 AND s.first <= $2 AND s.letters >= $3
       AND NOT EXISTS (
         SELECT 1 FROM letter_replies r JOIN letters_from_pauseai p ON p.id = r.letter_id
         WHERE p.mailing_id = s.mailing_id AND NOT r.from_us AND NOT r.from_supporter
           AND NOT EXISTS (SELECT 1 FROM letter_events e WHERE e.letter_id = r.letter_id AND e.status = 'auto_reply'
             AND e.details->>'gmailMessageId' = r.gmail_message_id))
     ORDER BY s.mailing_id`,
    [hoursBefore(now, ANSWERED_WITHIN_DAYS * 24), hoursBefore(now, MAILING_QUIET_DAYS * 24), MAILING_ENOUGH],
  );
  return unansweredFound(unanswered);
}

/**
 * The broadcasts to supporters that got nothing back, the same way, by how
 * many each channel needs. Anything that came back counts, an automatic
 * reply or a reaction too: each shows that what comes back is collected.
 */
async function broadcastReplies(now: Date): Promise<Found> {
  const unanswered = await query<Unanswered>(
    `WITH sent AS (
       SELECT c.mailing_id, min(c.sent_at) AS first, count(*) AS copies
       FROM broadcast_messages c WHERE c.sent_at IS NOT NULL GROUP BY c.mailing_id)
     SELECT m.id::int AS id, s.first AS sent FROM sent s JOIN mailings m ON m.id = s.mailing_id
     WHERE s.first > $1 AND s.first <= $2 AND s.copies >= CASE m.channel WHEN 'text' THEN $3::int ELSE $4::int END
       AND NOT EXISTS (
         SELECT 1 FROM broadcast_replies r JOIN broadcast_messages c ON c.id = r.message_id
         WHERE c.mailing_id = m.id)
     ORDER BY m.id`,
    [
      hoursBefore(now, ANSWERED_WITHIN_DAYS * 24),
      hoursBefore(now, BROADCAST_QUIET_DAYS * 24),
      BROADCAST_ENOUGH.text,
      BROADCAST_ENOUGH.email,
    ],
  );
  return unansweredFound(unanswered);
}

/** What runs each check. */
const CHECKS: Record<HealthCheck, (now: Date) => Promise<Found>> = {
  database,
  jobs,
  "email-sending": emailSending,
  "text-sending": textSending,
  "letters-queue": lettersQueue,
  "new-civicrm-people": (now) =>
    quiet("new-civicrm-people", "SELECT max(first_seen_at) AS last FROM civicrm_contacts", now),
  "new-luma-sign-ups": (now) => quiet("new-luma-sign-ups", "SELECT max(registered_at) AS last FROM luma_guests", now),
  "letters-written": (now) =>
    quiet("letters-written", "SELECT max(created_at) AS last FROM letters WHERE kind = 'supporter'", now),
  // Any reply from the politician's side, an automatic one too: it came by the same way.
  "letter-replies": (now) =>
    quiet(
      "letter-replies",
      `SELECT max(r.at) AS last FROM letter_replies r JOIN letters l ON l.id = r.letter_id
       WHERE l.kind = 'supporter' AND NOT r.from_us AND NOT r.from_supporter`,
      now,
    ),
  "mailing-replies": mailingReplies,
  "broadcast-replies": broadcastReplies,
};

/**
 * One group's checks that run for the organisation (checksOf()), run
 * together, as its address answers; none for a group with none, whose
 * address is a 404 there.
 */
export async function checkHealth(group: HealthGroup, now: Date): Promise<GroupFound | undefined> {
  const checks = checksOf(group, await currentOrganisation());
  if (checks.length === 0) return undefined;
  return groupFound(group, checks, await Promise.all(checks.map((check) => CHECKS[check](now))));
}

/** Every group's checks that run for the organisation, as /api/health answers. */
export async function checkAllHealth(now: Date): Promise<GroupFound[]> {
  const groups = groupsOf(await currentOrganisation());
  return Promise.all(groups.map(async (group) => (await checkHealth(group, now))!));
}
