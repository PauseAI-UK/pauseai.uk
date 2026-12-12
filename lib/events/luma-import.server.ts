import "server-only";
import { hasPart } from "@/lib/organisations";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { JOBS } from "@/lib/import-runs";
import type { LumaImportResult } from "@/lib/import-run-types";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { asRun, type Ran } from "@/lib/server/import-runs.server";
import { alertStaffOfRun } from "@/lib/email/job-notifications.server";
import { offCalendar } from "@/lib/supporters/email-settings.server";
import { recordContactsPass, stillOnCalendar } from "@/lib/supporters/opt-outs.server";
import { refreshSupporterFacts, refreshSupportersList } from "@/lib/supporters/facts.server";
import { lookUpPlaces } from "@/lib/supporters/places.server";
import { linkSupporters } from "@/lib/supporters/records.server";
import { assignRuleOwners, ownerEmails } from "./staff-events.server";
import { tagUpcomingEvents, type UnclearEvent } from "./tagging.server";
import { notifyUntagged } from "./tag-notifications.server";
import type { LumaPage } from "@/lib/server/outside-services/luma-api.server";
import { OutsideFailure } from "@/lib/server/outside-services/outside-failure.server";
import {
  type CalendarEvent,
  listCalendarContacts,
  listCalendarEvents,
  type CalendarContact,
} from "@/lib/server/outside-services/luma-calendar.server";
import { getEventHostsAndQuestions, type EventHost } from "@/lib/server/outside-services/luma-event.server";
import {
  addLumaGuests,
  type EventGuest,
  getEventGuest,
  GUESTS_AT_ONCE,
  listEventGuests,
  type NewGuest,
} from "@/lib/server/outside-services/luma-guests.server";
import { keptError, problem } from "@/lib/server/problems.server";
import { withNumbersRead, type NumbersRead } from "@/lib/phone";
import { eventProblems } from "./sent-copy";
import { GUEST_STATUSES, type GuestStatus, isGuestStatus } from "./guests";
import { outsideId } from "@/lib/problems";
import { RETRY_REGISTERING_FOR } from "@/lib/supporters/forms";

// Copies our Luma calendar into luma_events, luma_people, luma_guests and
// luma_event_hosts: every public event, the guests who registered for each,
// our own events' hosts and the questions each asks, and the calendar's contacts, and from them who has
// left the calendar or come back (recordContactsPass). It registers again anyone a form asked Luma to register
// and Luma failed (retryRegistrations). Then where new supporters and events are
// (supporter-places.ts), tags on Luma for upcoming events with none (event-tagging.ts), and owners for events
// with none (staff-events.server.ts). Every 5 minutes (/api/cron/import-luma) or when staff
// ask, each run in the import log (import-runs.server.ts, as "import-luma").
//
// A run has its budget, 20 seconds (JOBS in lib/import-runs.ts), and
// shares Luma's 200 requests a minute with the site, so it reads what's
// changed first and backfills the rest over later runs. Every write is an
// upsert on Luma's ID that touches a row only when a value differs, so a
// run cut short leaves nothing half done, and a second run does nothing.

const JOB = "import-luma";

/** Luma requests left in the minute that the run leaves for the site's own fetches. */
const RATE_LIMIT_RESERVE = 50;
/** An event is live from three days after it starts, when guests still register and drop out. */
const LIVE_DAYS = 3;
/** A settled event's guests are read again this often, for late changes. */
const SETTLED_DAYS = 30;
/** A live event's guests are read again when last read this long ago: every run, as one starts every 5 minutes. */
const LIVE_REREAD = "4 minutes";
/** A live event's hosts are read again when last read this long ago: they seldom change, and each read is a request. */
const HOSTS_REREAD = "1 hour";
/** The supporter facts and the supporters list are worked out again at least this often, even by runs that changed nothing, for what other sources changed. */
const REFRESH_AT_LEAST = "1 hour";
/** A full pass over every event, for edits to old ones and deletions, this often. */
const FULL_EVENTS_HOURS = 20;
/** The most pages of contacts a run reads. Passes over every contact follow one another, this many pages a run: it's how we see who left or came back. */
const CONTACT_PAGES_PER_RUN = 10;

export type ImportList = "events" | "contacts";

/** Whether no run has worked out the supporter facts and the list again in the last REFRESH_AT_LEAST. */
async function refreshDue(db?: Queryable): Promise<boolean> {
  const [{ due }] = await query<{ due: boolean }>(
    `SELECT NOT EXISTS (SELECT 1 FROM import_runs WHERE job = $1 AND (result->>'refreshed')::boolean
       AND at > now() - $2::interval) AS due`,
    [JOB, REFRESH_AT_LEAST],
    db,
  );
  return due;
}

/** A full pass over the contacts failed partway: its cursor is dropped, outside the run's transaction. */
class ContactsPassFailed extends Error {
  constructor(public readonly cause: unknown) {
    super("A pass over the contacts failed", { cause });
  }
}

/** Why a run stopped early. */
type Stop = NonNullable<LumaImportResult["stoppedBy"]>;

/** What's left of the run's time and of Luma's minute. */
class Budget {
  requests = 0;
  stoppedBy: Stop | undefined;
  private remaining: number | undefined;
  private readonly started = performance.now();

  constructor(private readonly ms: number) {}

  /**
   * Fetches a page, counting it and noting Luma's rate limit, the last count
   * kept for a page that gives none, as a guest Luma doesn't have; a 429
   * ends the run.
   */
  async page<Page extends LumaPage<unknown>>(load: () => Promise<Page>): Promise<Page | undefined> {
    if (this.exhausted()) return undefined;
    try {
      const page = await load();
      this.requests++;
      this.remaining = page.remaining ?? this.remaining;
      return page;
    } catch (error) {
      if (!(error instanceof OutsideFailure && error.kind === "rate-limited")) throw error;
      problem(eventProblems.lumaRefused(), error);
      this.requests++;
      this.stoppedBy = "rate-limit";
      return undefined;
    }
  }

  /** Counts `n` requests made by a call that doesn't say how many Luma has left, such as adding guests. */
  spent(n: number): void {
    this.requests += n;
  }

  /** Whether the run should stop choosing more work, and why. */
  exhausted(): boolean {
    if (this.stoppedBy) return true;
    if (performance.now() - this.started > this.ms) this.stoppedBy = "time";
    else if (this.remaining !== undefined && this.remaining < RATE_LIMIT_RESERVE) this.stoppedBy = "rate-limit";
    return this.stoppedBy !== undefined;
  }
}

async function fullPassDue(list: ImportList, interval: string, db?: Queryable): Promise<boolean> {
  const [state] = await query<{ due: boolean }>(
    "SELECT full_pass_at IS NULL OR full_pass_at < now() - $2::interval AS due FROM luma_import_state WHERE list = $1",
    [list, interval],
    db,
  );
  return state?.due ?? true;
}

async function saveState(list: ImportList, cursor: string, finished: boolean, db?: Queryable): Promise<void> {
  await query(
    `INSERT INTO luma_import_state (list, cursor, full_pass_at) VALUES ($1, $2, CASE WHEN $3 THEN now() END)
     ON CONFLICT (org_id, list) DO UPDATE SET cursor = $2, full_pass_at = CASE WHEN $3 THEN now() ELSE luma_import_state.full_pass_at END`,
    [list, cursor, finished],
    db,
  );
}

/** Upserts an event, listed again if it was removed; returns whether anything was new or different. */
async function upsertEvent(event: CalendarEvent, db?: Queryable): Promise<boolean> {
  const rows = await query(
    `INSERT INTO luma_events (id, name, url, start_at, access, location, latitude, longitude, tags, created_at, location_type, visibility, require_approval, location_visibility, time_zone)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
     ON CONFLICT (org_id, id) DO UPDATE SET name = EXCLUDED.name, url = EXCLUDED.url, start_at = EXCLUDED.start_at,
       access = EXCLUDED.access, location = EXCLUDED.location, latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude,
       tags = EXCLUDED.tags, created_at = EXCLUDED.created_at, location_type = EXCLUDED.location_type,
       visibility = EXCLUDED.visibility, require_approval = EXCLUDED.require_approval,
       location_visibility = EXCLUDED.location_visibility, time_zone = EXCLUDED.time_zone, removed_at = NULL, changed_at = now()
     WHERE (luma_events.name, luma_events.url, luma_events.start_at, luma_events.access, luma_events.location, luma_events.latitude, luma_events.longitude, luma_events.tags, luma_events.created_at, luma_events.location_type, luma_events.visibility, luma_events.require_approval, luma_events.location_visibility, luma_events.time_zone, luma_events.removed_at)
       IS DISTINCT FROM (EXCLUDED.name, EXCLUDED.url, EXCLUDED.start_at, EXCLUDED.access, EXCLUDED.location, EXCLUDED.latitude, EXCLUDED.longitude, EXCLUDED.tags, EXCLUDED.created_at, EXCLUDED.location_type, EXCLUDED.visibility, EXCLUDED.require_approval, EXCLUDED.location_visibility, EXCLUDED.time_zone, NULL)
     RETURNING id`,
    [
      event.id,
      event.name,
      event.url,
      event.start_at,
      event.access,
      event.location && JSON.stringify(event.location),
      event.place?.latitude ?? null,
      event.place?.longitude ?? null,
      event.tags,
      event.createdAt,
      event.location_type ?? null,
      event.visibility,
      event.requireApproval,
      event.locationVisibility,
      event.timezone || null,
    ],
    db,
  );
  return rows.length > 0;
}

/**
 * The events, public or not, newest first: page by page until a page holds
 * nothing new or changed, or on a full pass, to the end, after which events
 * gone from the calendar's list are marked removed. Their guests stay.
 */
async function importEvents(budget: Budget): Promise<number> {
  const full = await fullPassDue("events", `${FULL_EVENTS_HOURS} hours`);
  const seen: string[] = [];
  let changed = 0;
  let cursor: string | undefined;
  do {
    const page = await budget.page(() => listCalendarEvents(cursor));
    if (!page) return changed;
    let changedOnPage = 0;
    for (const event of page.entries) {
      if (await upsertEvent(event)) changedOnPage++;
      seen.push(event.id);
    }
    changed += changedOnPage;
    cursor = page.nextCursor;
    if (!full && changedOnPage === 0) return changed;
  } while (cursor);
  if (full) {
    changed += await transaction(async (db) => {
      const removed = await query(
        `UPDATE luma_events SET removed_at = now(), changed_at = now()
         WHERE removed_at IS NULL AND NOT (id = ANY($1::text[])) RETURNING id`,
        [seen],
        db,
      );
      await saveState("events", "", true, db);
      return removed.length;
    });
  }
  return changed;
}

/**
 * The events whose guests are due a read, first first: live ones not read
 * in the last run; never read, newest first; settled ones last read within
 * three days of their start, or over a month ago. An event whose last read
 * failed goes to the back. Only our own events still listed: Luma shows no
 * guests for one another calendar runs, and a removed one's are kept as last
 * read.
 */
async function eventsDueGuests(db?: Queryable): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `SELECT id FROM luma_events
     WHERE access = 'manage' AND removed_at IS NULL AND (
       (start_at > now() - $1::interval AND (guests_synced_at IS NULL OR guests_synced_at < now() - $3::interval))
       OR guests_synced_at IS NULL
       OR (start_at <= now() - $1::interval
           AND (guests_synced_at < start_at + $1::interval OR guests_synced_at < now() - $2::interval)))
     ORDER BY guests_failure IS NOT NULL,
       CASE WHEN start_at > now() - $1::interval THEN 0 WHEN guests_synced_at IS NULL THEN 1 ELSE 2 END,
       start_at DESC`,
    [`${LIVE_DAYS} days`, `${SETTLED_DAYS} days`, LIVE_REREAD],
    db,
  );
  return rows.map((row) => row.id);
}

/** Upserts the people behind a page of guests, or an event's hosts; returns how many were new or different. */
async function upsertPeople(guests: Pick<EventGuest, "userId" | "email" | "name">[], db?: Queryable): Promise<number> {
  const people = new Map(guests.map((guest) => [guest.userId, guest]));
  const rows = await query(
    `INSERT INTO luma_people (user_id, email, name)
     SELECT user_id, email, name FROM unnest($1::text[], $2::text[], $3::text[]) AS p(user_id, email, name)
     WHERE user_id NOT IN (SELECT user_id FROM luma_erased)
     ON CONFLICT (org_id, user_id) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, changed_at = now()
     WHERE (luma_people.email, luma_people.name) IS DISTINCT FROM (EXCLUDED.email, EXCLUDED.name)
     RETURNING user_id`,
    [
      [...people.keys()],
      [...people.values()].map((guest) => guest.email.trim().toLowerCase()),
      [...people.values()].map((guest) => guest.name),
    ],
    db,
  );
  return rows.length;
}

/** Upserts a page of an event's guests; returns how many were new or different. */
async function upsertGuests(eventId: string, guests: NumbersRead<EventGuest>[], db?: Queryable): Promise<number> {
  const rows = await query(
    `INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at, phone, postcode, address_first_line, utm_source)
     SELECT g.id, $1, g.user_id, g.approval_status, g.registered_at, g.phone, g.postcode, g.address_first_line, g.utm_source
     FROM unnest($2::text[], $3::text[], $4::text[], $5::timestamptz[], $6::text[], $7::text[], $8::text[], $9::text[])
       AS g(id, user_id, approval_status, registered_at, phone, postcode, address_first_line, utm_source)
     WHERE g.user_id IN (SELECT user_id FROM luma_people)
     ON CONFLICT (org_id, id) DO UPDATE SET user_id = EXCLUDED.user_id, approval_status = EXCLUDED.approval_status,
       registered_at = EXCLUDED.registered_at, phone = EXCLUDED.phone, postcode = EXCLUDED.postcode,
       address_first_line = EXCLUDED.address_first_line, utm_source = EXCLUDED.utm_source, removed_at = NULL, changed_at = now()
     WHERE (luma_guests.user_id, luma_guests.approval_status, luma_guests.registered_at, luma_guests.phone, luma_guests.postcode, luma_guests.address_first_line, luma_guests.utm_source, luma_guests.removed_at)
       IS DISTINCT FROM (EXCLUDED.user_id, EXCLUDED.approval_status, EXCLUDED.registered_at, EXCLUDED.phone, EXCLUDED.postcode, EXCLUDED.address_first_line, EXCLUDED.utm_source, NULL)
     RETURNING id`,
    [
      eventId,
      guests.map((g) => g.id),
      guests.map((g) => g.userId),
      guests.map((g) => g.approvalStatus),
      guests.map((g) => g.registeredAt),
      guests.map((g) => g.phone),
      guests.map((g) => g.postcode),
      guests.map((g) => g.addressFirstLine),
      guests.map((g) => g.utmSource),
    ],
    db,
  );
  return rows.length;
}

/** What a read of one event gives when Luma no longer has it. */
const GONE = Symbol("gone");

/**
 * GONE for a read of an event Luma no longer has, as when it was deleted
 * since the last full pass; any other failure is thrown.
 */
function goneIfNotFound(error: unknown): typeof GONE {
  if (error instanceof OutsideFailure && error.kind === "not-found") return GONE;
  throw error;
}

/** Marks an event Luma no longer has removed, as the full pass would, keeping its guests. A listing on a later pass brings it back. */
async function markGone(eventId: string): Promise<void> {
  await query("UPDATE luma_events SET removed_at = now(), changed_at = now() WHERE id = $1", [eventId]);
}

/** A registration a form asked Luma for and Luma failed: its form entry, the event, and who to register. */
type FailedRegistration = NewGuest & { entryId: number; eventId: string };

/** The requests registering a batch of guests for one event makes: asking about the event, then adding them. */
const REQUESTS_PER_REGISTERING = 2;

/**
 * Registers again everyone whom a form asked Luma to register and Luma
 * failed (form_entry_luma's 'failed'), within RETRY_REGISTERING_FOR of their
 * signing up, and everyone a form couldn't send as the organisation had no
 * Luma key ('not-configured'), whenever they signed up, for an event still
 * to come and not removed, an event at a
 * time while the budget lasts, keeping what Luma says this time. Luma
 * failing again is a problem on the run (addLumaGuests). Leaves out someone
 * the event's guests here already have, as of the last read of them, by
 * their email, whatever their status, as they registered on Luma themselves
 * since, or an organiser declined them; and a paper sign-up upload's, whose
 * page keeps what Luma said and offers to send the file again. An event with
 * anyone registered is due its guests read again (eventsDueGuests), which the
 * run does next, budget allowing. Returns how many Luma took.
 */
async function retryRegistrations(budget: Budget): Promise<number> {
  const failed = await query<FailedRegistration>(
    `SELECT l.entry_id::int AS "entryId", l.event_id AS "eventId", f.name, f.email, f.postcode,
       f.address_first_line AS "addressFirstLine"
     FROM form_entry_luma l JOIN form_entries f ON f.id = l.entry_id JOIN luma_events e ON e.id = l.event_id
     WHERE (l.status = 'failed' AND f.created_at > now() - $1::interval OR l.status = 'not-configured')
       AND f.email IS NOT NULL
       AND e.start_at > now() AND e.removed_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM signup_upload_entries u WHERE u.entry_id = l.entry_id)
       AND NOT EXISTS (SELECT 1 FROM luma_guests g JOIN luma_people p USING (user_id)
         WHERE g.event_id = l.event_id AND g.removed_at IS NULL AND p.email = f.email_lower)
     ORDER BY l.event_id, l.entry_id`,
    [RETRY_REGISTERING_FOR],
  );
  let registered = 0;
  for (const [eventId, guests] of Map.groupBy(failed, (row) => row.eventId)) {
    if (budget.exhausted()) break;
    const statuses = await addLumaGuests(eventId, guests);
    budget.spent(REQUESTS_PER_REGISTERING * Math.ceil(guests.length / GUESTS_AT_ONCE));
    const said = guests.map((guest) => statuses.get(guest.email.toLowerCase())!);
    await query(
      `UPDATE form_entry_luma l SET status = s.status
       FROM unnest($1::bigint[], $2::text[]) AS s(entry_id, status) WHERE l.entry_id = s.entry_id AND l.event_id = $3`,
      [guests.map((guest) => guest.entryId), said, eventId],
    );
    const took = said.filter((status) => status === "added").length;
    if (took > 0) await query("UPDATE luma_events SET guests_synced_at = NULL WHERE id = $1", [eventId]);
    registered += took;
  }
  return registered;
}

/** What a read of one event's guests changed; cut short when the run's budget ran out partway, with what it changed before. */
type GuestCounts = { guests: number; people: number; removed?: true; cutShort?: true };

/** Marks guest `id` removed; returns 1 if it wasn't already, else 0. */
async function markGuestRemoved(id: string): Promise<number> {
  const rows = await query(
    "UPDATE luma_guests SET removed_at = now(), changed_at = now() WHERE id = $1 AND removed_at IS NULL RETURNING id",
    [id],
  );
  return rows.length;
}

/** The IDs of event `eventId`'s guests here, not removed, that aren't among `seen`. */
async function guestsUnseen(eventId: string, seen: string[]): Promise<string[]> {
  const rows = await query<{ id: string }>(
    "SELECT id FROM luma_guests WHERE event_id = $1 AND removed_at IS NULL AND NOT (id = ANY($2::text[])) ORDER BY id",
    [eventId, seen],
  );
  return rows.map((row) => row.id);
}

/**
 * When a guest became one, kept as their registration's time: when they
 * registered, or when a host added them to the event, as Luma gives one a
 * host added no time of registering. Null for one who isn't a guest: invited
 * and never answered, or declined without registering, as an invite turned
 * down, or one Luma declines once the event is over.
 */
function guestSince(guest: EventGuest): string | null {
  if (!isGuestStatus(guest.approvalStatus)) return null;
  if (guest.registeredAt) return guest.registeredAt;
  return guest.approvalStatus === "declined" ? null : guest.invitedAt;
}

/**
 * Every page of one event's guests, in one go, a list for each registration
 * status, as the whole list's invitees can be thousands; the statuses' lists
 * read side by side, so an event takes about as long as one list; skipping
 * any row that isn't a registration, such as an invite declined. A guest
 * whose status changed between two statuses' lists is in neither, so each
 * guest here that no list had is then asked about alone, and marked removed
 * at once if Luma no longer has them as a registration, so an event that lost
 * more guests than one run can ask about is finished over a few. After a complete
 * pass, the guests still unseen are marked removed and the event is marked
 * read; a failure is kept on the event instead, unless Luma no longer has it
 * (markGone). Cut short when the budget ran out partway.
 */
async function importGuests(eventId: string, budget: Budget): Promise<GuestCounts> {
  const counts: GuestCounts = { guests: 0, people: 0 };
  const seen: string[] = [];
  /** Keeps a page's registrations, each noted as seen; returns how many it had. */
  const keep = async (entries: EventGuest[]): Promise<number> => {
    const guests = entries
      .map((guest) => ({ ...guest, registeredAt: guestSince(guest) }))
      .filter((guest): guest is EventGuest & { registeredAt: string } => guest.registeredAt !== null);
    const { rows: unique, unread } = withNumbersRead(
      [...new Map(guests.map((guest) => [guest.id, guest])).values()],
      (await currentOrganisation()).country,
    );
    if (unread.length > 0) problem(eventProblems.numbersUnread({ unread: unread.length, event: outsideId(eventId) }));
    // Each added once it's known, as other lists add theirs in the meantime.
    const people = await upsertPeople(unique);
    const changed = await upsertGuests(eventId, unique);
    counts.people += people;
    counts.guests += changed;
    seen.push(...unique.map((guest) => guest.id));
    return unique.length;
  };
  /** Every page of one status's list, each kept: whether it was read to the end, or GONE. */
  const readList = async (status: GuestStatus): Promise<boolean | typeof GONE> => {
    let cursor: string | undefined;
    do {
      const page = await budget.page(() => listEventGuests(eventId, status, cursor)).catch(goneIfNotFound);
      if (!page || page === GONE) return page ?? false;
      await keep(page.entries);
      cursor = page.nextCursor;
    } while (cursor);
    return true;
  };
  try {
    // Every list ends before a failure in one is handled, so none writes after it.
    const lists = await Promise.allSettled(GUEST_STATUSES.map(readList));
    const failed = lists.find((list) => list.status === "rejected");
    if (failed) throw failed.reason;
    const read = lists.map((list) => (list as PromiseFulfilledResult<boolean | typeof GONE>).value);
    if (read.includes(GONE)) {
      await markGone(eventId);
      return { ...counts, removed: true };
    }
    if (read.includes(false)) return { ...counts, cutShort: true };
    for (const id of await guestsUnseen(eventId, seen)) {
      const one = await budget.page(() => getEventGuest(eventId, id));
      if (!one) return { ...counts, cutShort: true };
      // Gone from Luma, or no longer a registration: removed now, so a run that stops partway keeps each answer.
      if ((await keep(one.entries)) === 0) counts.guests += await markGuestRemoved(id);
    }
  } catch (error) {
    problem(eventProblems.eventGuests({ event: outsideId(eventId) }), error);
    await query("UPDATE luma_events SET guests_failure = $2 WHERE id = $1", [
      eventId,
      JSON.stringify(keptError(error)),
    ]);
    return counts;
  }
  counts.guests += await transaction(async (db) => {
    const removed = await query(
      `UPDATE luma_guests SET removed_at = now(), changed_at = now()
       WHERE event_id = $1 AND removed_at IS NULL AND NOT (id = ANY($2::text[])) RETURNING id`,
      [eventId, seen],
      db,
    );
    await query("UPDATE luma_events SET guests_synced_at = now(), guests_failure = NULL WHERE id = $1", [eventId], db);
    return removed.length;
  });
  return counts;
}

/**
 * The events whose hosts and questions are due a read, first first: our own
 * still on the calendar whose hosts or questions have never been read, which
 * reads every past one once, or whose day in the organisation's zone hasn't ended and whose
 * hosts weren't read in the last hour. Once its day is over and both have
 * been read, they're never read again. Those still to come first, then those never read, newest
 * first; one whose last read failed goes to the back.
 */
async function eventsDueHosts(db?: Queryable): Promise<string[]> {
  const rows = await query<{ id: string }>(
    `SELECT id FROM (
       SELECT id, start_at, hosts_synced_at, hosts_failure, questions,
         (start_at AT TIME ZONE $2::text)::date >= (now() AT TIME ZONE $2::text)::date AS live
       FROM luma_events WHERE access = 'manage' AND removed_at IS NULL) e
     WHERE hosts_synced_at IS NULL OR questions IS NULL OR (live AND hosts_synced_at < now() - $1::interval)
     ORDER BY hosts_failure IS NOT NULL, CASE WHEN live THEN 0 WHEN hosts_synced_at IS NULL THEN 1 ELSE 2 END, start_at DESC`,
    [HOSTS_REREAD, (await currentOrganisation()).timeZone],
    db,
  );
  return rows.map((row) => row.id);
}

type HostCounts = { hosts: number; people: number; removed?: true };

/**
 * One event's hosts: the people behind them, skipping anyone erased, then
 * the event's host rows, deleting those Luma no longer lists, and the event
 * marked read, with the questions it asks. A failure is kept on the event
 * instead, unless Luma no longer has it (markGone). Undefined when the
 * budget ran out first.
 */
async function importHosts(eventId: string, budget: Budget): Promise<HostCounts | undefined> {
  let hosts: EventHost[];
  let questions: string[];
  try {
    const page = await budget.page(() => getEventHostsAndQuestions(eventId)).catch(goneIfNotFound);
    if (!page) return undefined;
    if (page === GONE) {
      await markGone(eventId);
      return { hosts: 0, people: 0, removed: true };
    }
    hosts = [...new Map(page.entries.map((host) => [host.userId, host])).values()];
    questions = page.questions;
  } catch (error) {
    problem(eventProblems.eventHosts({ event: outsideId(eventId) }), error);
    await query("UPDATE luma_events SET hosts_failure = $2 WHERE id = $1", [eventId, JSON.stringify(keptError(error))]);
    return { hosts: 0, people: 0 };
  }
  return transaction(async (db) => {
    const people = await upsertPeople(hosts, db);
    const ids = hosts.map((host) => host.userId);
    // A host on the event's first read may have been there since it was made, so has no date
    // added; one found on a later read was added since the one before.
    const added = await query(
      `INSERT INTO luma_event_hosts (event_id, user_id, added_at)
     SELECT $1, user_id, CASE WHEN e.hosts_synced_at IS NULL THEN NULL ELSE now() END
     FROM unnest($2::text[]) AS h(user_id), luma_events e
     WHERE e.id = $1 AND user_id IN (SELECT user_id FROM luma_people) AND user_id NOT IN (SELECT user_id FROM luma_erased)
     ON CONFLICT DO NOTHING RETURNING user_id`,
      [eventId, ids],
      db,
    );
    const removed = await query(
      "DELETE FROM luma_event_hosts WHERE event_id = $1 AND NOT (user_id = ANY($2::text[])) RETURNING user_id",
      [eventId, ids],
      db,
    );
    await query(
      "UPDATE luma_events SET hosts_synced_at = now(), hosts_failure = NULL, questions = $2 WHERE id = $1",
      [eventId, questions],
      db,
    );
    return { hosts: added.length + removed.length, people };
  });
}

/** Sets when each contact joined the calendar, and that they're listed now; returns how many the join was news for. */
async function upsertContacts(contacts: CalendarContact[], db?: Queryable): Promise<number> {
  const unique = [...new Map(contacts.map((contact) => [contact.userId, contact])).values()];
  const rows = await query(
    `INSERT INTO luma_people (user_id, email, name, contact_since)
     SELECT user_id, email, name, contact_since
     FROM unnest($1::text[], $2::text[], $3::text[], $4::timestamptz[]) AS c(user_id, email, name, contact_since)
     WHERE user_id NOT IN (SELECT user_id FROM luma_erased)
     ON CONFLICT (org_id, user_id) DO UPDATE SET contact_since = EXCLUDED.contact_since, changed_at = now()
     WHERE luma_people.contact_since IS DISTINCT FROM EXCLUDED.contact_since
     RETURNING user_id`,
    [
      unique.map((c) => c.userId),
      unique.map((c) => c.email.trim().toLowerCase()),
      unique.map((c) => c.name),
      unique.map((c) => c.createdAt),
    ],
    db,
  );
  await query(
    "UPDATE luma_people SET contact_seen_at = now() WHERE user_id = ANY($1::text[])",
    [unique.map((c) => c.userId)],
    db,
  );
  return rows.length;
}

/** Notes that a full pass over the contacts begins now, and returns when. */
async function startContactsPass(db?: Queryable): Promise<Date> {
  const [state] = await query<{ pass_started_at: Date }>(
    `INSERT INTO luma_import_state (list, pass_started_at) VALUES ('contacts', now())
     ON CONFLICT (org_id, list) DO UPDATE SET pass_started_at = now() RETURNING pass_started_at`,
    [],
    db,
  );
  return state.pass_started_at;
}

/**
 * The contacts: one full pass after another, a few pages a run from a kept
 * cursor, so that within a few hours of anyone leaving or coming back,
 * a pass ends that saw it. When a pass ends, the contacts it didn't list
 * have left the calendar and those it did may have come back
 * (recordContactsPass), and it takes off the calendar those it listed whom
 * something of ours or CiviCRM's stops (stillOnCalendar). A pass whose start
 * wasn't noted ends without either.
 * Partway through a pass, a run first reads the newest, until a page holds
 * nothing new, so a new contact doesn't wait for the pass to come round. A
 * cursor Luma no longer honours is dropped, so the next run starts the pass
 * again. Says how many contacts and opt-outs changed, and how many pages it
 * read.
 */
async function importContacts(budget: Budget): Promise<{ changed: number; pages: number }> {
  const [state] = await query<{ cursor: string; pass_started_at: Date | null }>(
    "SELECT cursor, pass_started_at FROM luma_import_state WHERE list = $1",
    ["contacts"],
  );
  let cursor: string | undefined = state?.cursor || undefined;
  let changed = 0;
  let pages = 0;
  if (cursor) {
    let newest: string | undefined;
    do {
      const page = await budget.page(() => listCalendarContacts(newest));
      if (!page) break;
      const changedOnPage = await upsertContacts(page.entries);
      changed += changedOnPage;
      newest = page.nextCursor;
      pages++;
      if (changedOnPage === 0) break;
    } while (newest && pages < CONTACT_PAGES_PER_RUN);
  }
  // A pass beginning now notes when; one going on has noted it.
  const passStartedAt = cursor ? state.pass_started_at : await startContactsPass();
  // Only reading the last page finishes a pass: a run out of budget before
  // its first page hasn't read any.
  let finished = false;
  try {
    while (pages < CONTACT_PAGES_PER_RUN) {
      const page = await budget.page(() => listCalendarContacts(cursor));
      if (!page) break;
      changed += await upsertContacts(page.entries);
      cursor = page.nextCursor;
      pages++;
      if (cursor === undefined) {
        finished = true;
        break;
      }
    }
  } catch (error) {
    throw new ContactsPassFailed(error);
  }
  changed += await transaction(async (db) => {
    await saveState("contacts", cursor ?? "", finished, db);
    return finished && passStartedAt ? recordContactsPass(passStartedAt, db) : 0;
  });
  if (finished && passStartedAt) {
    // Each is a request to Luma, so only as many as the run has time for: the next pass still lists the rest.
    for (const address of await stillOnCalendar(passStartedAt)) {
      if (budget.exhausted()) break;
      await offCalendar(address);
    }
  }
  return { changed, pages };
}

/**
 * Runs the import, within `budgetMs` of fetching, keeping the run. Each step
 * keeps what it read as it goes, so a run that fails partway keeps what came
 * before, and the next takes up the rest; only one goes at a time
 * (lib/jobs/jobs.server.ts).
 */
export async function importLuma(startedBy: string, budgetMs: number = JOBS[JOB].budgetMs): Promise<LumaImportResult> {
  const { result } = await asRun(JOB, startedBy, alertStaffOfRun, async () => {
    try {
      const { owners, unclear, ...ran } = await run(budgetMs);
      await ownerEmails(owners);
      await notifyUntagged(unclear);
      return ran;
    } catch (error) {
      if (!(error instanceof ContactsPassFailed)) throw error;
      await saveState("contacts", "", false);
      throw error.cause;
    }
  });
  return result;
}

/** A run: what it did, the owners the rules gave events to, to be told, and the events it couldn't tag, to be asked about. */
async function run(
  budgetMs: number,
): Promise<Ran<LumaImportResult> & { owners: Map<string, string[]>; unclear: UnclearEvent[] }> {
  const result: LumaImportResult = {
    events: 0,
    eventsSynced: 0,
    eventsLeft: 0,
    guestsChanged: 0,
    hostsChanged: 0,
    people: 0,
    contacts: 0,
    supportersAdded: 0,
    linked: 0,
    requests: 0,
  };
  const budget = new Budget(budgetMs);
  result.events = await importEvents(budget);
  // Before the guests, so a run Luma's rate limit stops while reading them still registers someone Luma failed.
  const registered = await retryRegistrations(budget);
  if (registered > 0) result.registered = registered;
  const due = await eventsDueGuests();
  for (const eventId of due) {
    const counts = await importGuests(eventId, budget);
    result.guestsChanged += counts.guests;
    result.people += counts.people;
    if (counts.cutShort) break;
    result.eventsSynced++;
    if (counts.removed) result.events++;
  }
  result.eventsLeft = due.length - result.eventsSynced;
  for (const eventId of await eventsDueHosts()) {
    const counts = await importHosts(eventId, budget);
    if (!counts) break;
    if (counts.removed) result.events++;
    result.hostsChanged! += counts.hosts;
    result.people += counts.people;
  }
  const contacts = await importContacts(budget);
  result.contacts = contacts.changed;
  result.contactPages = contacts.pages;
  // Anyone new, from any source, gets their supporter; letters written since the last run too. A number given
  // since a supporter was linked merges them with whoever else gave it.
  const links = await linkSupporters(undefined, true);
  result.supportersAdded = links.supportersAdded;
  result.linked = links.linked;
  result.places = await lookUpPlaces();
  // Tagging events and giving them owners are the Events part's, so only an organisation with it does them.
  const hasEvents = hasPart(await currentOrganisation(), "outreach/events");
  const tagging = hasEvents ? await tagUpcomingEvents() : { tagged: 0, requests: 0, unclear: [] };
  result.eventsTagged = tagging.tagged;
  const changed =
    result.events +
      registered +
      tagging.tagged +
      result.guestsChanged +
      result.hostsChanged! +
      result.people +
      result.contacts +
      result.linked +
      result.places.postcodes +
      result.places.towns >
    0;
  // A record already linked may have changed, here or in another source, so everyone's facts, not only the
  // newly linked, and the list; after a change, or else if they haven't been for a while, as they take seconds.
  if (changed || (await refreshDue())) {
    await refreshSupporterFacts();
    await refreshSupportersList();
    result.refreshed = true;
  }
  // New events, and any whose owner's account went, get their owners by the rules, which go by their tags too.
  const owners = hasEvents ? await transaction((db) => assignRuleOwners(db)) : new Map<string, string[]>();
  result.requests = budget.requests + tagging.requests;
  if (budget.stoppedBy) result.stoppedBy = budget.stoppedBy;
  return { status: changed ? "ok" : "unchanged", result, owners, unclear: tagging.unclear };
}
