import { withGlobal } from "@/lib/import-runs";
import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { currentSite, type Site } from "@/lib/site-url.server";
import { randomBytes } from "node:crypto";
import { FAILURES_TO_STOP } from "./days";
import {
  eventsOf,
  isMpStanding,
  mpLinksAmong,
  registeredFor,
  REST_MINUTES,
  sendingStopsAt,
  toGoing,
  waitStopsAt,
  type BroadcastChannel,
  type BroadcastTerms,
} from "./broadcasts";
import { byChannel, type Provider } from "@/lib/providers";
import type { Topic } from "@/lib/supporters/contact-permissions";
import {
  checkMailingDoc,
  conditionsIn,
  fieldsIn,
  plainCondition,
  type MailingRecipientValues,
} from "@/lib/mailings/doc";
import { now } from "@/lib/now";
import type { StoredFilter } from "@/lib/stored-filters";
import { logChange } from "@/lib/server/audit.server";
import { ON_VARIANT, SEND_AGAIN } from "./drafts.server";
import { TOPICS_OF } from "./written.server";
import {
  byProvider,
  COPY_PROVIDERS,
  fail,
  refusedNow,
  skip,
  type EmailProvider,
  type TextProvider,
} from "./providers.server";
import { blockedAddresses, pastTheirDays, supporterAudience, type SupporterRecipient } from "./recipients.server";
import type { AfterWhat } from "./rolling";
import { GOING } from "@/lib/supporters/records.server";
import { query } from "@/lib/server/db.server";
import { hashOf } from "@/lib/supporters/preference-links.server";
import { paced, type ChannelMessage, type ChannelResult, type UnsentMessage } from "@/lib/letters/channels.server";
import { attachmentsOf } from "@/lib/mailings/drafts.server";
import { broadcastEmail, copyLinks, goingEvents, type GoingEvent } from "./email-message.server";
import { withWriteLinks } from "./write-links.server";
import { newMessageId } from "@/lib/server/mime.server";
import { notifyAfresh } from "@/lib/email/notify.server";
import { ended } from "@/lib/notifications/records.server";
import { broadcastGaveUp, broadcastWaiting } from "./broadcast-notifications.server";
import { recordOptOut, type OptOut } from "@/lib/supporters/opt-outs.server";
import {
  checkSuppression,
  civicrmKey,
  SUPPRESSION_BATCH,
  type Suppressions,
} from "@/lib/server/outside-services/civicrm.server";
import type { Attachment } from "@/lib/server/outside-services/postmark.server";
import { type KeptError, keptError, problem } from "@/lib/server/problems.server";
import type { Reported } from "@/lib/problems";
import { templateParams } from "./whatsapp-texts.server";
import { unreachable } from "./unreachable.server";
import { broadcastProblems } from "./copy";
import {
  forTemplate,
  STOP_REASON_FACTS,
  WAIT_REASON_FACTS,
  waitReasonOf,
  type StopReason,
  type WaitReason,
} from "./statuses";
import type { TextPlace } from "./text-parts";
import { pictureAddress } from "./text-pictures.server";
import { copyHasEvent } from "./copy-events";

// Sending broadcasts to supporters, in the send-mailings run every 15 minutes, as
// mailings to politicians go. A broadcast that's due starts: who it goes to
// is found then (supporterAudience), a copy each, once to each address,
// each with its own unsubscribe link. One that keeps adding people
// (lib/broadcasts/rolling.ts) goes to those past their days, and each run
// adds those who have passed theirs since, till its end. Its copies go in batches, each checked
// just before: anyone who has opted out since is skipped, and every address
// or number is checked with CiviCRM's checkSuppression, which drops anyone
// PauseAI mustn't bulk email, keeping that as an opt-out of ours, or text,
// where the organisation's people's answers include Global's.
// Each broadcast goes by its provider (COPY_PROVIDERS in providers.server.ts),
// for which a run makes a sender (CopySender), and one loop sends by any. An
// email goes one copy at a time at its provider's pace: Postmark's broadcast
// stream, or hello@'s Gmail, which sends up to a day's limit and carries on
// the next day. A text goes by WhatsApp, where its keys are set. A provider
// that can't send now, as a Gmail no longer connected, has its broadcast
// wait, its page saying why. Nothing goes unchecked: with no complete CiviCRM pull for a
// day, or CiviCRM not answering, a broadcast waits, and staff are told
// once; it goes by itself when it can. A text scheduled before WhatsApp has
// approved its template waits for that past its time, staff told once. One
// that has waited WAIT_DAYS (lib/broadcasts/days.ts), or hasn't all gone by
// its finish (sendingStopsAt), stops, and its watchers are told who it
// didn't reach. A broadcast whose
// sender can't send for now, or two of whose copies fail in a row, rests a
// while (REST_MINUTES), so nothing that fails every copy can fail everyone;
// a limit or an outage it rests through for as long as it lasts, telling
// staff once it's been hours (heldBack). A broadcast is sent once every
// copy has gone to its provider, whatever its provider says of them after:
// one Postmark is still trying, or says nothing of, shows as delayed on its
// page (COPY_STATE in pages.server.ts).

/** Who the audit log says started and finished a broadcast. */
const JOB = "send-mailings";

/** How old the latest complete CiviCRM pull can be, for a broadcast to go. */
const FRESH_HOURS = 24;

type Due = {
  id: number;
  state: "scheduled" | "sending";
  channel: BroadcastChannel;
  provider: Provider;
  topics: Topic[];
  filter: StoredFilter;
  dueAt: Date;
  finishMinutes: number | null;
  /** A rolling one's days after, what they count from, and its end (lib/broadcasts/rolling.ts); none for one that goes once. */
  afterDays: number | null;
  afterWhat: AfterWhat | null;
  endsAt: Date | null;
  title: string;
  waitingSince: Date | null;
  waitReason: StopReason | null;
  /** Its template's variants' state with WhatsApp: pending while it's reviewing either, approved once it has approved each. */
  templateStatus: string | null;
};

const DUE_COLUMNS = `id::int AS id, state, channel, provider, ${TOPICS_OF} AS topics, filter, due_at AS "dueAt",
  finish_minutes AS "finishMinutes", after_days AS "afterDays", after_what AS "afterWhat", ends_at AS "endsAt",
  coalesce(nullif(subject, ''), title) AS title, waiting_since AS "waitingSince",
  wait_reason AS "waitReason",
  (SELECT CASE WHEN bool_or(v.status = 'pending') THEN 'pending' ELSE min(v.status) END
   FROM whatsapp_templates t JOIN whatsapp_template_variants v ON v.id IN (t.default_variant_id, t.conditional_variant_id)
   WHERE t.id = template_id) AS "templateStatus"`;

/**
 * Whether a complete CiviCRM pull has finished in the last FRESH_HOURS, at
 * an organisation whose people's answers include PauseAI Global's
 * (withGlobal()); at any other, which has no pull to wait for, always.
 */
async function pullFresh(): Promise<boolean> {
  if (!withGlobal(await currentOrganisation())) return true;
  const [row] = await query(
    `SELECT 1 FROM import_runs WHERE job = 'import-civicrm' AND status IN ('ok', 'unchanged')
       AND at > now() - make_interval(hours => $1) LIMIT 1`,
    [FRESH_HOURS],
  );
  return Boolean(row);
}

/**
 * Stops a broadcast that hasn't all gone in time: its copies still to go
 * are cancelled, and its watchers are told why and how many it
 * didn't reach, which for one that never started is everyone it would go to
 * now.
 */
async function giveUp(broadcast: Due, reason: StopReason): Promise<void> {
  const cancelled = await query(
    "UPDATE broadcast_messages SET status = 'cancelled' WHERE mailing_id = $1 AND status = 'scheduled' RETURNING id",
    [broadcast.id],
  );
  // Who else it didn't reach, beside the cancelled: for one that kept failing, those refused (SEND_AGAIN), which
  // Resume sends to.
  const alsoNotReached = STOP_REASON_FACTS[reason].countsRefused
    ? (
        await query<{ n: number }>(
          `SELECT count(*)::int AS n FROM broadcast_messages c WHERE c.mailing_id = $1 AND ${SEND_AGAIN}`,
          [broadcast.id],
        )
      )[0].n
    : 0;
  const notReached =
    broadcast.state === "scheduled" ? (await dueNow(broadcast)).length : cancelled.length + alsoNotReached;
  await query(
    `UPDATE mailings SET state = 'cancelled', gave_up = true, wait_reason = $2,
       wait_said = CASE WHEN $4 THEN wait_said END,
       wait_failure = CASE WHEN $4 THEN wait_failure END,
       waiting_since = coalesce(waiting_since, $3), updated_at = now() WHERE id = $1`,
    [broadcast.id, reason, now(), STOP_REASON_FACTS[reason].keepsSaid],
  );
  await logChange(JOB, "stop broadcast", { id: broadcast.id, was: broadcast.state });
  await ended("broadcast-waiting", { mailing: broadcast.id });
  await notifyAfresh(broadcastGaveUp, { mailing: broadcast.id }, { people: notReached });
}

/**
 * Stops every text on a template WhatsApp paused or disabled, scheduled or
 * sending, as one that hasn't all gone in time stops (giveUp), each
 * one's watchers told. Returns how many it stopped.
 */
export async function stopTextsOn(variantId: number): Promise<number> {
  const texts = await query<Due>(
    `SELECT ${DUE_COLUMNS} FROM mailings
     WHERE audience = 'supporters' AND state IN ('scheduled', 'sending') AND ${ON_VARIANT} ORDER BY id`,
    [variantId],
  );
  for (const text of texts) await giveUp(text, "template");
  return texts.length;
}

/**
 * Has a broadcast wait for `reason`, from now if it wasn't, telling staff
 * once; or stops it, if it has waited WAIT_DAYS for CiviCRM. Those run from when it
 * began to wait, by the site's clock, not from its time: one that's days
 * into sending when CiviCRM first fails has them all, unless its
 * finish comes first, which staff are told (waitEndsAt). WhatsApp's
 * approval of a text's template is waited for till its finish, whenever
 * that is (startDueBroadcasts). `failure` is
 * how CiviCRM's check last failed, kept for its page.
 */
async function wait(broadcast: Due, reason: WaitReason, failure?: KeptError): Promise<void> {
  if (!WAIT_REASON_FACTS[reason].tillFinish && broadcast.waitingSince && now() >= waitStopsAt(broadcast.waitingSince)) {
    return giveUp(broadcast, reason);
  }
  const began = now();
  await query(
    `UPDATE mailings SET waiting_since = coalesce(waiting_since, $3), wait_reason = $2, wait_said = NULL, wait_failure = $4
     WHERE id = $1`,
    [broadcast.id, reason, began, failure ? JSON.stringify(failure) : null],
  );
  if (broadcast.waitingSince) return;
  await notifyAfresh(broadcastWaiting, { mailing: broadcast.id }, {});
}

/** A broadcast's terms, as its row keeps them. */
const termsOf = (broadcast: Pick<Due, "channel" | "topics">): BroadcastTerms => ({
  channel: broadcast.channel,
  topics: broadcast.topics,
});

/** The conditions a broadcast's words turn on: its parts', and its template's second variant's. */
async function conditionsUsed(id: number): Promise<Set<string>> {
  const [row] = await query<{ body: unknown; condition: string | null }>(
    "SELECT m.body, t.condition FROM mailings m LEFT JOIN whatsapp_templates t ON t.id = m.template_id WHERE m.id = $1",
    [id],
  );
  return new Set([
    ...conditionsIn(checkMailingDoc(row.body)!).map(plainCondition),
    ...(row.condition ? [row.condition] : []),
  ]);
}

/**
 * Who a broadcast goes to now: everyone its filter finds, or for a rolling
 * one, those of them past their days (pastTheirDays).
 */
async function dueNow(broadcast: Due): Promise<SupporterRecipient[]> {
  const { recipients } = await supporterAudience(broadcast.filter, termsOf(broadcast));
  if (broadcast.afterDays === null) return recipients;
  const rolling = { afterDays: broadcast.afterDays, afterWhat: broadcast.afterWhat! };
  return pastTheirDays(recipients, rolling, eventsOf(broadcast.filter.params));
}

/**
 * Makes a copy for each a broadcast goes to now (dueNow), but those who have
 * one, once to each address, each with its Message-ID and the topics whose
 * yes it goes under. All in one statement, as a broadcast can go to
 * thousands and a run has seconds. Its unsubscribe link's token is made as
 * it goes (newToken). Each copy keeps the conditions its reader meets, but
 * where their MP stands on the asks its words don't turn on, of which there
 * are many for each reader. Someone with a copy, whatever became of it,
 * never gets another, so a rolling broadcast reaches each person once.
 */
async function addCopies(broadcast: Due): Promise<void> {
  const [recipients, used, organisation] = await Promise.all([
    dueNow(broadcast),
    conditionsUsed(broadcast.id),
    currentOrganisation(),
  ]);
  const rows = recipients.map((recipient) => ({
    supporter_id: recipient.id,
    address: recipient.address,
    merge_values: {
      name: recipient.name,
      values: recipient.values,
      meets: recipient.meets.filter((condition) => !isMpStanding(condition) || used.has(condition)),
    },
    rfc_message_id: newMessageId(organisation),
    topics: recipient.topics,
  }));
  await query(
    `INSERT INTO broadcast_messages (mailing_id, supporter_id, address, status, merge_values, rfc_message_id, topics)
     SELECT $1, r.supporter_id, r.address, 'scheduled', r.merge_values, r.rfc_message_id,
       ARRAY(SELECT jsonb_array_elements_text(r.topics))
     FROM jsonb_to_recordset($2::jsonb)
       AS r(supporter_id bigint, address text, merge_values jsonb, rfc_message_id text, topics jsonb)
     ON CONFLICT DO NOTHING`,
    [broadcast.id, JSON.stringify(rows)],
  );
}

/** Starts a broadcast that's due: a copy for each it goes to now (addCopies). */
async function start(broadcast: Due): Promise<void> {
  await addCopies(broadcast);
  await query(
    "UPDATE mailings SET state = 'sending', waiting_since = NULL, wait_reason = NULL, wait_said = NULL, wait_failure = NULL, updated_at = now() WHERE id = $1",
    [broadcast.id],
  );
  await logChange(JOB, "start mailing", { id: broadcast.id });
}

/**
 * Starts every broadcast that's due, as mailings to politicians: a text
 * only once WhatsApp has approved its template, which it waits for; and
 * only once a CiviCRM pull has completed in the last day, or it waits. One
 * still not started by its finish stops (giveUp): never approved
 * ("approval"), or waiting for CiviCRM ("late"). Returns those it started.
 */
export async function startDueBroadcasts(): Promise<number[]> {
  const due = await query<Due>(
    `SELECT ${DUE_COLUMNS} FROM mailings
     WHERE audience = 'supporters' AND state = 'scheduled' AND due_at <= $1 ORDER BY due_at, id`,
    [now()],
  );
  const started: number[] = [];
  const fresh = await pullFresh();
  for (const broadcast of due) {
    const unapproved = broadcast.templateStatus === "pending";
    const stops = sendingStopsAt(broadcast);
    if (stops && now() >= stops) {
      // Past its finish before a run could start it: it ran out of time, as one at a day's limit does.
      await giveUp(broadcast, unapproved ? "approval" : broadcast.waitingSince ? "late" : "limit");
      continue;
    }
    if (unapproved) {
      await wait(broadcast, "approval");
      continue;
    }
    // Approved since it began to wait for that: anything else it waits for, it waits for afresh.
    const waited = waitReasonOf(broadcast.waitReason);
    if (waited && forTemplate(waited)) {
      await query("UPDATE mailings SET waiting_since = NULL, wait_reason = NULL WHERE id = $1", [broadcast.id]);
      broadcast.waitingSince = null;
    }
    // An event message is under no consent, so it needn't wait for CiviCRM's news of who has stopped.
    if (!fresh && !toGoing(broadcast)) {
      await wait(broadcast, "pull");
      continue;
    }
    await start(broadcast);
    started.push(broadcast.id);
  }
  return started;
}

/** A copy still to go, as kept. */
type Copy = {
  id: number;
  address: string;
  rfcMessageId: string;
  topics: Topic[];
  /** Their name with them, none for someone who has none. */
  mergeValues: MailingRecipientValues & { name: string | null };
};

/** Each copy's answer now: whether any of its topics says yes, and if none, why. */
async function answers(copies: Copy[]): Promise<Map<number, "yes" | "blocked" | "unsubscribed" | "no-permission">> {
  const rows = await query<{ id: number; yes: boolean; blocked: boolean; unsubscribed: boolean }>(
    `SELECT c.id::int AS id, bool_or(d.send = 'yes') AS yes, bool_or(d.reason = 'blocked') AS blocked,
       bool_or(d.reason = 'unsubscribed') AS unsubscribed
     FROM broadcast_messages c CROSS JOIN LATERAL unnest(c.topics) t (topic)
       JOIN mailings m ON m.id = c.mailing_id
       -- A mailing's channel is the way its consent is asked by: an email's or a text's.
       CROSS JOIN LATERAL contact_permission(t.topic, m.channel, c.address) d
     WHERE c.id = ANY($1::bigint[]) GROUP BY c.id`,
    [copies.map((copy) => copy.id)],
  );
  const said = new Map(rows.map((row) => [row.id, row]));
  return new Map(
    copies.map((copy) => {
      const row = said.get(copy.id);
      if (row?.yes) return [copy.id, "yes"];
      if (row?.blocked) return [copy.id, "blocked"];
      return [copy.id, row?.unsubscribed ? "unsubscribed" : "no-permission"];
    }),
  );
}

/**
 * Each copy of an event message's answer now: no for an email address
 * blocked since it was scheduled, or someone no longer going to any of its
 * events, as they cancelled or were declined. What they've said yes or no
 * to isn't asked.
 */
async function goingAnswers(broadcast: Due, copies: Copy[]): Promise<Map<number, "yes" | "blocked" | "not-going">> {
  const [blocked, going] = await Promise.all([
    byChannel(broadcast.channel, {
      email: () => blockedAddresses(copies.map((copy) => copy.address)),
      // A number's blocks are asked of its own (checkCopies).
      text: async () => new Set<string>(),
    })(),
    query<{ id: number }>(
      `SELECT c.id::int AS id FROM broadcast_messages c
       WHERE c.id = ANY($1::bigint[]) AND EXISTS (
         SELECT 1 FROM luma_guests g JOIN supporter_links k ON k.luma_user_id = g.user_id
         WHERE k.supporter_id = c.supporter_id AND g.event_id = ANY($2) AND ${GOING})`,
      [copies.map((copy) => copy.id), eventsOf(broadcast.filter.params)],
    ),
  ]);
  const still = new Set(going.map((row) => row.id));
  return new Map(
    copies.map((copy) => [copy.id, blocked.has(copy.address) ? "blocked" : still.has(copy.id) ? "yes" : "not-going"]),
  );
}

/**
 * What CiviCRM says of some addresses, or some numbers, SUPPRESSION_BATCH a
 * call; throws if it doesn't answer. At an organisation whose people's
 * answers aren't Global's too (withGlobal()), asking nothing, that it
 * hasn't checked any.
 */
async function suppressions(values: string[], of: "email" | "phone"): Promise<Suppressions> {
  const found: Suppressions = { emails: new Map(), phones: new Map() };
  // Global's CiviCRM knows only the people of an organisation whose answers include its own: none of another's is
  // checked, and our own records, which said yes, stand.
  if (!withGlobal(await currentOrganisation())) {
    for (const value of values) {
      found.emails.set(value, "unchecked");
      found.phones.set(value, { doNotPhone: false, doNotSms: false });
    }
    return found;
  }
  const key = await civicrmKey();
  for (let i = 0; i < values.length; i += SUPPRESSION_BATCH) {
    const batch = values.slice(i, i + SUPPRESSION_BATCH);
    const { emails, phones } = await checkSuppression(key, of === "email" ? batch : [], of === "phone" ? batch : []);
    for (const [address, block] of emails) found.emails.set(address, block);
    for (const [number, block] of phones) found.phones.set(number, block);
  }
  return found;
}

/**
 * A copy's message, as its person gets it: the broadcast's words for them
 * and its files, its unsubscribe link at its foot and in its headers, and
 * its links to write to their MP by the same token. An event message's foot
 * names its `events` they're going to, in the link's place.
 */
function copyMessage(
  site: Site,
  broadcast: Sending,
  copy: Copy,
  linkToken: string,
  attachments: Attachment[],
  events: (GoingEvent & { id: string })[] | undefined,
): ChannelMessage {
  const fields = fieldsIn(checkMailingDoc(broadcast.body)!);
  return {
    ...broadcastEmail(
      site.organisation,
      broadcast,
      { address: copy.address, values: withWriteLinks(site, copy.mergeValues, linkToken, fields) },
      copyLinks(site, linkToken),
      attachments,
      // Those of an event message's events they were going to when it started, which its foot names.
      events?.filter((event) => copy.mergeValues.meets.includes(registeredFor(event.id))),
    ),
    copyId: copy.id,
    messageId: copy.rfcMessageId,
    // An event message goes whatever they've opted out of, "Do not email" too.
    ...(events && { transactional: true }),
  };
}

/** What a run of sending broadcasts did, and how many copies of those sending are left to go. */
export type BroadcastRun = { sent: number; skipped: number; failed: number; waiting: number; left: number };

type Sending = Due & {
  subject: string;
  body: unknown;
  sentFrom: string;
  fromName: string;
  /** Whether its tries were failing in the last REST_MINUTES (tryFailed). */
  resting: boolean;
  /** How many tries at its copies have failed one after another (failedInARow). */
  failedInARow: number;
  /** Since when its sender has said at every try that it can't send for now (heldBack); null if it hasn't. */
  heldBackSince: Date | null;
};

/** How long a broadcast's sender can say it can't send for now, with nothing going, before staff are told. */
const HELD_BACK_HOURS = 6;

/**
 * Notes that a broadcast's sender said it can't send for now, as at a day's
 * limit, which passes by itself: it rests (tryFailed), and never stops for
 * it, but once nothing has gone for HELD_BACK_HOURS, its watchers are
 * told, once, with what the sender last `said`.
 */
async function heldBack(broadcast: Sending, said: string): Promise<void> {
  const [{ since }] = await query<{ since: Date }>(
    `UPDATE mailings SET try_failed_at = now(), held_back_since = coalesce(held_back_since, $2)
     WHERE id = $1 RETURNING held_back_since AS since`,
    [broadcast.id, now()],
  );
  broadcast.heldBackSince = since;
  if (now().getTime() - since.getTime() < HELD_BACK_HOURS * 60 * 60 * 1000) return;
  // Told once, whichever run gets here first.
  const telling = await query(
    "UPDATE mailings SET held_back_told = true WHERE id = $1 AND NOT held_back_told RETURNING id",
    [broadcast.id],
  );
  if (telling.length === 0) return;
  await notifyAfresh(broadcastWaiting, { mailing: broadcast.id }, { said });
}

/** Notes that a broadcast held back (heldBack) has sent a copy, so it isn't any more. */
async function notHeldBack(broadcast: Sending): Promise<void> {
  if (!broadcast.heldBackSince) return;
  await query("UPDATE mailings SET held_back_since = NULL, held_back_told = false WHERE id = $1", [broadcast.id]);
  broadcast.heldBackSince = null;
}

/**
 * Notes that a broadcast's tries are failing as of now, for it to rest
 * from (REST_MINUTES), however often the sending is called, which the
 * background function does again at once while anything else is going.
 */
async function tryFailed(broadcast: Sending): Promise<void> {
  await query("UPDATE mailings SET try_failed_at = now() WHERE id = $1", [broadcast.id]);
}

/**
 * Keeps how many of a broadcast's copies have failed one after another: one
 * more for a copy that failed, none for one that went. Others, skipped or
 * held, leave it as it was. Returns how many.
 */
async function failedInARow(broadcast: Sending, failed: boolean): Promise<number> {
  const count = failed ? broadcast.failedInARow + 1 : 0;
  if (count !== broadcast.failedInARow) {
    await query("UPDATE mailings SET failed_in_a_row = $2 WHERE id = $1", [broadcast.id, count]);
    broadcast.failedInARow = count;
  }
  return count;
}

/**
 * The most copies of a broadcast taken at once, to be checked with CiviCRM
 * together: few, as those a run doesn't get to are put back.
 */
const TAKE = 20;

/**
 * Takes the next copies of a broadcast still to go, up to `limit`, as
 * `sending`, so no other run takes them, and none goes twice should this
 * run stop before its provider's answer is kept. Those never tried go first,
 * then those that failed before and are to go again (Resume): those most
 * likely to fail again, so they can't stop it before the rest have gone.
 */
async function nextCopies(id: number, limit: number): Promise<Copy[]> {
  const failedBefore = (copy: string) => copyHasEvent(copy, "e.kind = 'failed'");
  const copies = await query<Copy & { failedBefore: boolean }>(
    `WITH next AS (
       SELECT id FROM broadcast_messages b WHERE mailing_id = $1 AND status = 'scheduled' AND address IS NOT NULL
         AND (not_before IS NULL OR not_before <= now())
       ORDER BY ${failedBefore("b")}, id LIMIT $2 FOR UPDATE SKIP LOCKED)
     UPDATE broadcast_messages c SET status = 'sending', sending_since = now() FROM next WHERE c.id = next.id
     RETURNING c.id::int AS id, c.address, c.rfc_message_id AS "rfcMessageId", c.topics, c.merge_values AS "mergeValues",
       ${failedBefore("c")} AS "failedBefore"`,
    [id, limit],
  );
  return copies.sort((a, b) => Number(a.failedBefore) - Number(b.failedBefore) || a.id - b.id);
}

/**
 * Puts copies taken and not sent back to go later: those still sending, not
 * one skipped or kept meanwhile. None went, so each is as one never handed
 * to its provider (hand).
 */
async function putBack(copies: Copy[]): Promise<void> {
  await query(
    `UPDATE broadcast_messages SET status = 'scheduled', sending_since = NULL, handed_at = NULL
     WHERE id = ANY($1::bigint[]) AND status = 'sending'`,
    [copies.map((copy) => copy.id)],
  );
}

/**
 * Marks a copy as handed to its provider, just before it is. From then,
 * until the provider's answer is kept, it may have gone, which is what
 * failLeftSending goes by.
 */
async function hand(copy: Copy): Promise<void> {
  await query("UPDATE broadcast_messages SET handed_at = now() WHERE id = $1", [copy.id]);
}

/**
 * Sends a batch of copies a run has taken, by `send`, which marks each that
 * went (`went`) and says whether to go on with the broadcast. Anything it
 * throws, which is only before a copy reaches its provider (send in
 * email.server.ts never throws after), puts back every copy of the batch that
 * didn't go, to go next run, and is reported: they never went, so they're
 * tried again, never failed.
 */
async function withCare(taken: Copy[], send: (went: (id: number) => void) => Promise<boolean>): Promise<boolean> {
  const went = new Set<number>();
  try {
    return await send((id) => went.add(id));
  } catch (error) {
    const left = taken.filter((copy) => !went.has(copy.id));
    await putBack(left);
    // Named by the batch's first, which is always there.
    problem(broadcastProblems.copyNotSentYet({ copy: taken[0].id }), error);
    return false;
  }
}

/**
 * Keeps what became of a copy (keepSent), marking one that went, or may
 * have (`went`). Keeping one of those, if that fails, is reported, and the
 * copy left sending (failLeftSending), as it mustn't go twice; for one that
 * didn't go, it's thrown, for withCare to put it back.
 */
async function keep(
  provider: Provider,
  copy: Copy,
  result: KeptResult,
  run: BroadcastRun,
  went: (id: number) => void,
): Promise<void> {
  const unkept = unkeptProblem(copy.id, result);
  if (unkept) went(copy.id);
  try {
    await keepSent(provider, copy, result, run);
  } catch (error) {
    if (!unkept) throw error;
    problem(unkept, error);
  }
}

/**
 * The problem of a copy that can't be kept as what its send came to, for
 * one that mustn't go twice: it went, or its send broke off with no answer,
 * so it may have. None for one that didn't go, which is put back.
 */
function unkeptProblem(copy: number, result: KeptResult): Reported | undefined {
  if (result.sent) return broadcastProblems.copySentUnrecorded({ copy });
  switch (result.why) {
    case "may-have-gone":
      return broadcastProblems.copyMayHaveGone({ copy });
    case "blocked":
    case "refused":
    case "unreachable":
    case "stopped":
    case "held":
      return undefined;
  }
}

/** How long a copy can be `sending` before the run that took it must have stopped: longer than any run. */
const STOPPED_MINUTES = 30;

/**
 * Deals with the copies a run took and stopped before finishing with. One
 * it had handed to its provider (hand) may have gone, so it's failed:
 * sending it again could send twice. One it had only taken never went, so
 * it's put back to go, or cancelled if its broadcast has stopped since.
 */
async function failLeftSending(run: BroadcastRun): Promise<void> {
  const stopped = "c.status = 'sending' AND c.sending_since < now() - make_interval(mins => $1)";
  await query(
    `UPDATE broadcast_messages c
     SET status = CASE WHEN m.state = 'sending' THEN 'scheduled' ELSE 'cancelled' END, sending_since = NULL
     FROM mailings m
     WHERE m.id = c.mailing_id AND c.handed_at IS NULL AND ${stopped}`,
    [STOPPED_MINUTES],
  );
  const left = await query<{ id: number }>(
    `SELECT c.id::int AS id FROM broadcast_messages c WHERE ${stopped} ORDER BY c.id`,
    [STOPPED_MINUTES],
  );
  for (const { id } of left) await fail(id, { unfinished: true });
  run.failed += left.length;
}

/**
 * What a copy's send came to that's kept on the copy: any but its provider
 * saying it can't send for now, when the copy is put back as it was
 * (sendCopies).
 */
type KeptResult = Exclude<ChannelResult, { why: "later" }>;

/**
 * Keeps what became of a copy sent: that it went, and the Message-ID it
 * went with, where the provider gave it another. Its send, with the
 * provider's ID for it, is in the send log, which its send kept. One its
 * provider refused is as its refusal says (applyRefusal, which its webhook
 * shares), and counted as skipped or failed.
 */
async function keepSent(
  provider: Provider,
  { id: copyId, address }: Copy,
  result: KeptResult,
  run: BroadcastRun,
): Promise<void> {
  if (result.sent) {
    await query(
      `UPDATE broadcast_messages SET status = 'sent', sent_at = now(), sending_since = NULL,
         rfc_message_id = coalesce($2, rfc_message_id)
       WHERE id = $1`,
      [copyId, result.messageId ?? null],
    );
    run.sent++;
    return;
  }
  switch (result.why) {
    case "blocked":
    case "unreachable":
    case "stopped":
      await COPY_PROVIDERS[provider].applyRefusal(refusedNow(copyId, address), result);
      run.skipped++;
      return;
    case "held":
      await COPY_PROVIDERS[provider].applyRefusal(refusedNow(copyId, address), result);
      return;
    case "refused":
      await COPY_PROVIDERS[provider].applyRefusal(refusedNow(copyId, address), result);
      run.failed++;
      return;
    // One whose send broke off may have gone: kept as never finished, so Resume never sends it again.
    case "may-have-gone":
      await fail(copyId, { unfinished: true });
      run.failed++;
      return;
  }
}

/** Gives a copy about to go its unsubscribe link's token, keeping only the token's hash. */
async function newToken(copy: Copy): Promise<string> {
  const token = randomBytes(18).toString("base64url");
  await query("UPDATE broadcast_messages SET link_token_hash = $2 WHERE id = $1", [copy.id, hashOf(token)]);
  return token;
}

/**
 * A copy that can't go, as CiviCRM's check blocks it, and the opt-out of
 * ours that keeps that, where it's ours to keep; or as its number isn't on
 * WhatsApp.
 */
type Blocked = { copy: Copy; optOut?: OptOut; reason?: "unreachable" };

/**
 * How a broadcast's copies go, by its provider, for a run: its pace, whether
 * it can send now, how many more it can send today, CiviCRM's check of its
 * copies' addresses or numbers, and sending one.
 */
type CopySender = {
  /** The ms between two sends. */
  gap: number;
  /** Whether it can send now (ready, COPY_PROVIDERS). */
  ready(): Promise<boolean>;
  /** How many more it can send today; null for no limit. */
  remainingToday(): Promise<number | null>;
  /** What CiviCRM says of the copies' addresses or numbers; throws if it doesn't answer. */
  ask(copies: Copy[]): Promise<Suppressions>;
  /** Which of the copies that answer blocks. */
  blocked(copies: Copy[], said: Suppressions): Promise<Blocked[]>;
  send(copy: Copy): Promise<ChannelResult>;
};

/**
 * Checks copies just before they go: those whose answer is no now are
 * skipped with why; CiviCRM's check drops anyone blocked, keeping it as an
 * opt-out of ours where it's ours to keep. Returns those that can go; or
 * undefined when the broadcast waits, as CiviCRM didn't answer, with its
 * copies put back.
 */
async function checkCopies(
  broadcast: Sending,
  sender: CopySender,
  copies: Copy[],
  run: BroadcastRun,
): Promise<Copy[] | undefined> {
  const eventMessage = toGoing(broadcast);
  const said = eventMessage ? await goingAnswers(broadcast, copies) : await answers(copies);
  const going: Copy[] = [];
  for (const copy of copies) {
    const answer = said.get(copy.id)!;
    if (answer === "yes") going.push(copy);
    else {
      await skip(copy.id, answer);
      run.skipped++;
    }
  }
  if (going.length === 0) return [];
  // An event message is under no consent, so CiviCRM isn't asked who has stopped: only a text's number must be on WhatsApp.
  if (eventMessage) {
    const off = await byChannel(broadcast.channel, {
      // An address's blocks are asked of when it's sent (sendWith in lib/email/email.server.ts).
      email: async () => new Set<string>(),
      text: () =>
        unreachable(
          broadcast.provider,
          going.map((copy) => copy.address),
        ),
    })();
    for (const copy of going.filter((one) => off.has(one.address))) {
      await skip(copy.id, "unreachable");
      run.skipped++;
    }
    return going.filter((copy) => !off.has(copy.address));
  }
  let suppressed: Suppressions;
  try {
    suppressed = await sender.ask(going);
  } catch (error) {
    // Nothing is sent unchecked.
    problem(broadcastProblems.civicrmCheckFailed(), error);
    await putBack(going);
    await wait(broadcast, "civicrm", keptError(error));
    return undefined;
  }
  const blocked = await sender.blocked(going, suppressed);
  for (const { copy, optOut, reason } of blocked) {
    if (optOut) await recordOptOut(optOut);
    await skip(copy.id, reason ?? "suppressed");
    run.skipped++;
  }
  if (broadcast.waitingSince) {
    await query(
      "UPDATE mailings SET waiting_since = NULL, wait_reason = NULL, wait_said = NULL, wait_failure = NULL WHERE id = $1",
      [broadcast.id],
    );
    broadcast.waitingSince = null;
  }
  return going.filter((copy) => !blocked.some((one) => one.copy === copy));
}

/**
 * The copies of an email CiviCRM blocks: any it says mustn't be emailed at
 * all, or bulk emailed, each kept as an opt-out of ours, but not "No bulk
 * emails" while the person's lift of it waits to go to CiviCRM, as their
 * choice stands.
 */
async function blockedEmails(copies: Copy[], said: Suppressions): Promise<Blocked[]> {
  const lifting = await liftsOnTheirWay(copies.map((copy) => copy.address));
  return copies.flatMap((copy): Blocked[] => {
    const block = said.emails.get(copy.address)!;
    // One CiviCRM hasn't checked follows our own records, which said yes.
    if (block === "none" || block === "unchecked") return [];
    if (block === "bulk" && lifting.has(copy.address)) return [{ copy }];
    const optOut: OptOut = {
      address: copy.address,
      list: block === "all" ? "all" : "bulk",
      source: "civicrm-check",
      sourceRef: `check ${copy.id}`,
      unsubscribedAt: now(),
      messageId: copy.id,
    };
    return [{ copy, optOut }];
  });
}

/**
 * The copies of a text that can't go: any whose number has CiviCRM's "Do
 * not SMS", which stops WhatsApp too, and any whose number isn't on
 * WhatsApp. None is kept as an opt-out of ours: CiviCRM's import already
 * brings its flag into consent.
 */
async function blockedNumbers(provider: Provider, copies: Copy[], said: Suppressions): Promise<Blocked[]> {
  const off = await unreachable(
    provider,
    copies.map((copy) => copy.address),
  );
  return copies.flatMap((copy): Blocked[] => {
    if (said.phones.get(copy.address)!.doNotSms) return [{ copy }];
    return off.has(copy.address) ? [{ copy, reason: "unreachable" }] : [];
  });
}

/** Those of `addresses` whose lift of "No bulk emails" waits to go to CiviCRM. */
async function liftsOnTheirWay(addresses: string[]): Promise<Set<string>> {
  const rows = await query<{ email: string }>(
    `SELECT DISTINCT email FROM civicrm_updates
     WHERE change = 'allow_bulk_email' AND status IS NULL AND email = ANY($1::text[])`,
    [addresses],
  );
  return new Set(rows.map((row) => row.email));
}

/**
 * An email's sender: by its provider, `gap` ms apart, each copy with its
 * unsubscribe link and the broadcast's files.
 */
async function emailSender(broadcast: Sending, provider: EmailProvider, gapOverride?: number): Promise<CopySender> {
  const gap = gapOverride ?? provider.gapMs;
  const send = paced(provider.send, gap);
  const attachments = await attachmentsOf(broadcast.id);
  const events = toGoing(broadcast) ? await goingEvents(eventsOf(broadcast.filter.params)) : undefined;
  return {
    gap,
    ready: () => provider.ready(broadcast.sentFrom),
    remainingToday: () => provider.remainingToday(broadcast.sentFrom),
    ask: (copies) =>
      suppressions(
        copies.map((copy) => copy.address),
        "email",
      ),
    blocked: blockedEmails,
    send: async (copy) =>
      send(copyMessage(await currentSite(), broadcast, copy, await newToken(copy), attachments, events), "broadcast"),
  };
}

/** A version of a text as it's sent: who it's for, none for its own; its template; and its place. */
type SentVersion = {
  condition: string | null;
  name: string | null;
  status: string | null;
  body: unknown;
  place: TextPlace | null;
  header: string | null;
  pictureId: string | null;
};

/**
 * A text's sender: by its provider, its template filled in for each person, with
 * its place or picture, if its top has one, up to the provider's daily limit; for someone who
 * meets its second version's condition, that version's. A version with a
 * link to write to their MP gives the copy a link token for it, as an
 * email's unsubscribe link does. `template` when a template of the text's isn't approved
 * now, as WhatsApp paused or disabled it, which stops the text.
 */
async function textSender(broadcast: Sending, provider: TextProvider): Promise<CopySender | "template"> {
  const versions = await query<SentVersion>(
    `SELECT NULL AS condition, coalesce(d.meta_name, d.name) AS name, d.status, d.body, h.place, d.header,
       h.picture_id AS "pictureId", 1 AS place_in_order
     FROM mailings m JOIN whatsapp_templates t ON t.id = m.template_id
       JOIN whatsapp_template_variants d ON d.id = t.default_variant_id
       LEFT JOIN broadcast_headers h ON h.mailing_id = m.id AND h.variant = 'default'
     WHERE m.id = $1
     UNION ALL
     SELECT t.condition, coalesce(c.meta_name, c.name), c.status, c.body, h.place, c.header, h.picture_id, 2
     FROM mailings m JOIN whatsapp_templates t ON t.id = m.template_id
       JOIN whatsapp_template_variants c ON c.id = t.conditional_variant_id
       LEFT JOIN broadcast_headers h ON h.mailing_id = m.id AND h.variant = 'conditional'
     WHERE m.id = $1
     ORDER BY place_in_order`,
    [broadcast.id],
  );
  if (!versions.length || versions.some((version) => version.status !== "approved")) return "template";
  const [own, other] = versions;
  // Its fields are each template's, as WhatsApp has them.
  const bodies = new Map(versions.map((version) => [version, checkMailingDoc(version.body)!]));
  const versionFor = (copy: Copy) => (other && copy.mergeValues.meets.includes(other.condition!) ? other : own);
  return {
    gap: provider.gapMs,
    ready: () => provider.ready(broadcast.sentFrom),
    remainingToday: () => provider.remainingToday(broadcast.sentFrom),
    ask: (copies) =>
      suppressions(
        copies.map((copy) => copy.address),
        "phone",
      ),
    blocked: (copies, said) => blockedNumbers(broadcast.provider, copies, said),
    send: async (copy) => {
      // Its words can't be made: thrown, as nothing has gone, so it's put back.
      const version = versionFor(copy);
      const body = bodies.get(version)!;
      const fields = fieldsIn(body);
      const linked = mpLinksAmong(fields).length > 0;
      const site = await currentSite();
      const params = templateParams(
        body,
        linked ? withWriteLinks(site, copy.mergeValues, await newToken(copy), fields) : copy.mergeValues,
      );
      // One whose send breaks off may have gone (textSent): failed, as an email is, never sent twice.
      return provider.send(
        copy.address,
        {
          name: version.name!,
          params,
          ...(version.header === "location" && version.place && { place: version.place }),
          ...(version.header === "image" && version.pictureId && { picture: pictureAddress(site, version.pictureId) }),
        },
        "broadcast",
        copy.id,
      );
    },
  };
}

/**
 * Sends a broadcast's copies by its sender, one at a time, its gap apart,
 * until there are none, it's `until`, or the sender can send no more today,
 * when the rest wait for a later run: a few taken at a time, checked, and
 * each handed over and sent, or put back. A copy that fails is failed alone,
 * as one address's or number's trouble is its own, and the rest go on. But
 * no more go, and the broadcast rests (REST_MINUTES), once the sender
 * answers that it can't send for now (`later`), which fails none, or two
 * copies have failed one after the other, here or in runs before, as
 * whatever failed them may fail them all. FAILURES_TO_STOP failed tries in
 * a row stop it, counting the sender's refusals that last till someone
 * fixes its account (`fixNeeded`), but never one that passes by itself, as
 * a day's limit does: it goes on after that, however long it rests
 * (heldBack). Counts the broadcast as waiting when CiviCRM didn't answer.
 */
async function sendCopies(broadcast: Sending, sender: CopySender, run: BroadcastRun, until: number): Promise<void> {
  const { gap } = sender;
  while (Date.now() + gap < until) {
    // Its provider can't send now, as a Gmail not connected, or no longer, or WhatsApp not set up here: it waits, as
    // its page says.
    if (!(await sender.ready())) {
      run.waiting++;
      return;
    }
    const remaining = (await sender.remainingToday()) ?? TAKE;
    // No more than there's time to send at the sender's pace, nor than it can send today.
    const room = gap ? Math.max(1, Math.floor((until - Date.now()) / gap)) : TAKE;
    const copies = await nextCopies(broadcast.id, Math.min(TAKE, room, remaining));
    if (copies.length === 0) return;
    const going = await withCare(copies, async (went) => {
      const checked = await checkCopies(broadcast, sender, copies, run);
      if (!checked) {
        run.waiting++;
        return false;
      }
      for (const [i, copy] of checked.entries()) {
        if (Date.now() + gap >= until) {
          await putBack(checked.slice(i));
          return false;
        }
        await hand(copy);
        const result = await sender.send(copy);
        if (!result.sent && result.why === "later") {
          // It can't send for now, as Gmail sometimes says: this copy and the rest wait, rather than fail.
          await putBack(checked.slice(i));
          // A limit, or the provider busy or down, passes by itself: it rests, and goes on after, however long that
          // takes. A try refused till someone fixes the account counts towards stopping, as it would never end,
          // though it fails nobody.
          if (result.fixNeeded) await restOrStop(broadcast, await failedInARow(broadcast, true));
          else await heldBack(broadcast, result.detail);
          return false;
        }
        await keep(broadcast.provider, copy, result, run, went);
        if (result.sent) await notHeldBack(broadcast);
        const failed = !result.sent && failedTry(result);
        // One skipped or held, for the person's own sake, leaves the count as it was.
        if (!result.sent && !failed) continue;
        const inARow = await failedInARow(broadcast, failed);
        if (inARow < 2) continue;
        // Two in a row: the rest wait, so nothing fails everyone.
        await putBack(checked.slice(i + 1));
        await restOrStop(broadcast, inARow);
        return false;
      }
      return true;
    });
    if (!going) return;
  }
}

/**
 * Whether a copy that didn't go, and was kept so (keepSent), is a failed
 * try of its broadcast's, which counts towards resting and stopping it:
 * one its provider refused, or whose send broke off; not one skipped or
 * held for the person's own sake.
 */
function failedTry(result: Exclude<UnsentMessage, { why: "later" }>): boolean {
  switch (result.why) {
    case "refused":
    case "may-have-gone":
      return true;
    case "blocked":
    case "unreachable":
    case "stopped":
    case "held":
      return false;
  }
}

/** Rests a broadcast `inARow` of whose tries have failed one after another, or stops it at FAILURES_TO_STOP. */
async function restOrStop(broadcast: Sending, inARow: number): Promise<void> {
  if (inARow >= FAILURES_TO_STOP) await giveUp(broadcast, "failing");
  else await tryFailed(broadcast);
}

/**
 * Sends every broadcast sending with no copy left to go: a rolling one only
 * once it has ended, as it adds people till then.
 */
async function finishBroadcasts(): Promise<void> {
  const finished = await query<{ id: number }>(
    `UPDATE mailings m SET state = 'sent', updated_at = now()
     WHERE m.state = 'sending' AND m.audience = 'supporters' AND (m.after_days IS NULL OR m.ends_at <= $1)
       AND NOT EXISTS (SELECT 1 FROM broadcast_messages c WHERE c.mailing_id = m.id AND c.status IN ('scheduled', 'sending'))
     RETURNING m.id::int AS id`,
    [now()],
  );
  for (const { id } of finished) await logChange(JOB, "finish mailing", { id });
}

/**
 * Sends the copies of every broadcast that's sending, oldest due first,
 * until there are none or it's `until` (a time in ms); `gap` is the ms
 * between two emails, in place of their provider's own. A broadcast that
 * hasn't all gone by when it stops (sendingStopsAt) is stopped, as its days
 * ran out ("limit"), or, if it's waiting for CiviCRM then, as CiviCRM was
 * down when they did ("late"). One with no sender, a text on the live site,
 * counts as waiting, and one resting after a failed try sends none. First,
 * copies an earlier run took and never finished are failed, or put back if
 * they never reached their provider (failLeftSending). A rolling broadcast
 * adds those who have passed their days since (addCopies), but a list's
 * only with a CiviCRM pull in the last day, as starting one waits for; on a
 * run without, it adds them at a later run, and sends those it has, each
 * checked with CiviCRM as it goes. At its end, one with nothing left to go
 * is sent, never stopped.
 */
export async function sendDueBroadcasts(until: number, gap?: number): Promise<BroadcastRun> {
  const run: BroadcastRun = { sent: 0, skipped: 0, failed: 0, waiting: 0, left: 0 };
  await failLeftSending(run);
  await finishBroadcasts();
  const sending = await query<Sending>(
    `SELECT ${DUE_COLUMNS}, subject, body, sent_from AS "sentFrom", from_name AS "fromName",
       coalesce(try_failed_at > now() - make_interval(mins => $1), false) AS resting,
       failed_in_a_row AS "failedInARow", held_back_since AS "heldBackSince"
     FROM mailings WHERE audience = 'supporters' AND state = 'sending' ORDER BY due_at, id`,
    [REST_MINUTES],
  );
  const fresh = sending.some((one) => one.afterDays !== null && !toGoing(one)) && (await pullFresh());
  for (const broadcast of sending) {
    const stops = sendingStopsAt(broadcast);
    if (stops && now() >= stops) {
      await giveUp(broadcast, broadcast.waitingSince ? "late" : "limit");
      continue;
    }
    if (broadcast.afterDays !== null && (fresh || toGoing(broadcast))) await addCopies(broadcast);
    // Resting after failed tries: nothing to ask of its provider till it's done.
    if (broadcast.resting) continue;
    const sender = await byProvider(broadcast.provider, {
      email: (provider) => emailSender(broadcast, provider, gap),
      text: (provider) => textSender(broadcast, provider),
    });
    if (sender === "template") await giveUp(broadcast, "template");
    else await sendCopies(broadcast, sender, run, until);
  }
  await finishBroadcasts();
  const [{ left }] = await query<{ left: number }>(
    `SELECT count(*)::int AS left FROM broadcast_messages c JOIN mailings m ON m.id = c.mailing_id
     WHERE m.state = 'sending' AND m.audience = 'supporters' AND c.status = 'scheduled' AND c.address IS NOT NULL`,
  );
  run.left = left;
  return run;
}
