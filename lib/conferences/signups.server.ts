import "server-only";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { site } from "@/lib/content/site";
import { send } from "@/lib/email/sending.server";
import type { GuestStatus } from "@/lib/events/guests";
import { firstOf, pageNumber, type ParamValue } from "@/lib/list-params";
import { now } from "@/lib/now";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import { addLumaGuest } from "@/lib/server/outside-services/luma-guests.server";
import { problem } from "@/lib/server/problems.server";
import { parseSort } from "@/lib/staff-sort";
import { sendBulkNotice } from "@/lib/supporters/email-settings.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import type { FormName } from "@/lib/supporters/forms";
import { conferenceEmailsCopy, conferenceProblems } from "./sent-copy";
import {
  dayStatus,
  SIGNUP_SORTS,
  type ConferenceSignup,
  type KeptAnswer,
  type NewSignup,
  type SignupConference,
  type SignupCounts,
  type SignupDay,
  type SignupEvent,
  type SignupEventStatus,
  type SignupResult,
  type SignupSort,
  type SignupsPage,
  type SupporterSignup,
} from "./signups";

// Sign-ups to a conference (conference_signups): keeping one, which every
// conference's own form calls, and reading them for the staff pages. Who
// signed up is the sign-up's form entry. The days they're coming are what
// Luma holds (luma_guests), and, until the import has copied a new
// registration, what the form asked of Luma (form_entry_luma).

/** The conference with `slug`, as its sign-up form needs it; undefined for none. */
export async function conferenceForSignup(slug: string): Promise<SignupConference | undefined> {
  const [row] = await query<
    Omit<SignupConference, "events"> & { events: (Omit<SignupEvent, "startAt"> & { startAt: string })[] }
  >(
    `SELECT c.id::int AS id, c.slug, c.name,
       (SELECT coalesce(json_agg(json_build_object('id', e.id, 'name', e.name, 'url', 'https://luma.com/' || e.url,
           'startAt', e.start_at, 'requireApproval', e.require_approval) ORDER BY e.start_at, e.id), '[]')
         FROM conference_events ce JOIN luma_events e ON e.id = ce.luma_event_id
         WHERE ce.conference_id = c.id AND e.removed_at IS NULL) AS events
     FROM conferences c WHERE c.slug = $1`,
    [slug],
  );
  return row && { ...row, events: row.events.map((event) => ({ ...event, startAt: new Date(event.startAt) })) };
}

/** Whether someone with `email` has signed up for conference `id`. */
async function signedUp(id: number, email: string, db?: Queryable): Promise<boolean> {
  const rows = await query(
    `SELECT 1 FROM conference_signups s JOIN form_entries f ON f.id = s.entry_id
     WHERE s.conference_id = $1 AND lower(trim(f.email)) = lower(trim($2)) LIMIT 1`,
    [id, email],
    db,
  );
  return rows.length > 0;
}

/**
 * Signs someone up for `conference`, from its form `form`:
 *
 * 1. registers them on Luma for each of its events they ticked, at once.
 *    Luma emails them its confirmation for each, or, for an event that
 *    needs approval, that their request is waiting;
 * 2. keeps the sign-up, whatever Luma said, with what it said for each
 *    event;
 * 3. emails them that we have their request, if they asked for a bed or
 *    Luma holds a place of theirs for approval, from our own address;
 * 4. emails them a way to lift "No bulk emails", if it stops what the box
 *    they ticked asked for (sendBulkNotice).
 *
 * Someone who has signed up for it already, by their email, is refused
 * before Luma is asked. Two sends of one form at the same moment are told
 * apart as the sign-up is kept, so only one is.
 */
export async function signUp(
  conference: SignupConference,
  form: FormName,
  signup: NewSignup,
  request?: Request,
): Promise<SignupResult> {
  if (await signedUp(conference.id, signup.email)) return { ok: false, reason: "already" };

  const events = conference.events.filter((event) => signup.events.includes(event.id));
  const answers = await Promise.all(
    events.map((event) =>
      addLumaGuest(event.id, {
        name: signup.name,
        email: signup.email,
        postcode: signup.postcode,
        addressFirstLine: signup.addressFirstLine,
      }),
    ),
  );
  const luma = events.map((event, i) => ({ eventId: event.id, status: answers[i].status }));
  if (luma.some((event) => event.status === "not-configured")) problem(conferenceProblems.lumaNotConfigured());

  const at = now().toISOString();
  const kept: KeptAnswer[] = signup.answers.map((answer) => ({ form: "signup", at, ...answer }));
  const entry = await transaction(async (db) => {
    // Held until the transaction ends, so a second send of the same form waits here, then finds the first.
    await query("SELECT pg_advisory_xact_lock($1, hashtext(lower(trim($2))))", [conference.id, signup.email], db);
    if (await signedUp(conference.id, signup.email, db)) return undefined;
    const id = await addFormEntry(
      form,
      {
        name: signup.name,
        email: signup.email,
        phone: signup.phone,
        addressFirstLine: signup.addressFirstLine,
        city: null,
        postcode: signup.postcode,
        consent: signup.consent,
        utmSource: signup.utmSource,
      },
      luma,
      db,
    );
    await query(
      "INSERT INTO conference_signups (conference_id, entry_id, answers, bed) VALUES ($1, $2, $3::jsonb, $4)",
      [conference.id, id, JSON.stringify(kept), signup.bed ? "waiting" : null],
      db,
    );
    return id;
  });
  if (entry === undefined) return { ok: false, reason: "already" };

  const days: SignupDay[] = events.map((event, i) => ({
    event: event.id,
    status: dayStatus(answers[i].status === "added", event.requireApproval),
  }));
  const pending = events.filter((_, i) => days[i].status === "pending").map((event) => event.name);
  const waiting = signup.bed || pending.length > 0;
  if (waiting) {
    // An email that doesn't go is reported where it's sent, and the sign-up stands.
    await send(
      {
        // From the address people write to us at, as a broadcast to supporters is, so a reply reaches someone.
        From: `${emailSettingsCopy.fromName} <${site.contactEmail}>`,
        To: signup.email,
        Subject: conferenceEmailsCopy.requestReceived.subject(conference.name),
        TextBody: conferenceEmailsCopy.requestReceived.body({
          name: signup.name,
          conference: conference.name,
          asked: { bed: signup.bed, events: pending },
        }),
      },
      "conference-notice",
    );
  }
  await sendBulkNotice(entry, emailSettingsCopy.bulkNotice.where[form], request);
  return { ok: true, days, waiting };
}

/** A sign-up as the query gives it: `luma` is where Luma has them for each event, `asked` what the form asked of Luma. */
type SignupRow = Omit<ConferenceSignup, "events"> & {
  luma: { event: string; status: GuestStatus }[];
  asked: { event: string; added: boolean; requireApproval: boolean }[];
};

/**
 * Where a sign-up stands for each event: as Luma has them, for an event the
 * import has them a guest of, else as the form asked and Luma answered.
 */
function eventStatuses(row: Pick<SignupRow, "luma" | "asked">): Record<string, SignupEventStatus> {
  const statuses: Record<string, SignupEventStatus> = {};
  for (const { event, added, requireApproval } of row.asked)
    statuses[event] = { from: "form", status: dayStatus(added, requireApproval) };
  for (const { event, status } of row.luma) statuses[event] = { from: "luma", status };
  return statuses;
}

/**
 * Where a sign-up stands, as two columns of a query whose `s` is the
 * sign-up, `f` its form entry and `k` its supporter's link: `luma`, its
 * supporter's registrations on Luma for its conference's events, those of
 * all their Luma users, so someone who registered on Luma themselves is
 * found too, and of two for one event, such as a supporter with two
 * addresses, one that's going last, to be the one said; and `asked`, what
 * the form asked of Luma.
 */
const STANDING = `
       (SELECT coalesce(json_agg(json_build_object('event', g.event_id, 'status', g.approval_status)
            ORDER BY g.approval_status = 'approved', g.id), '[]')
          FROM supporter_links u JOIN luma_guests g ON g.user_id = u.luma_user_id
          JOIN conference_events ce ON ce.luma_event_id = g.event_id AND ce.conference_id = s.conference_id
         WHERE u.supporter_id = k.supporter_id AND g.removed_at IS NULL) AS luma,
       (SELECT coalesce(json_agg(json_build_object('event', l.event_id, 'added', l.status = 'added',
            'requireApproval', e.require_approval)), '[]')
          FROM form_entry_luma l JOIN luma_events e ON e.id = l.event_id WHERE l.entry_id = f.id) AS asked`;

/** How many sign-ups a page of a conference's shows. */
const SIGNUPS_PAGE_SIZE = 100;

/** What a conference's page's URL says of its sign-ups: which page of them, and how they're sorted. */
export type SignupsSearch = { page?: ParamValue; sort?: ParamValue; dir?: ParamValue };

/**
 * A page of conference `id`'s sign-ups, `pageSize` to a page, each with
 * where it stands for the conference's events (STANDING): as `search`
 * sorts them, by name or by when they signed up, and newest first unless
 * it says.
 */
export async function listSignups(
  id: number,
  search: SignupsSearch = {},
  pageSize = SIGNUPS_PAGE_SIZE,
): Promise<SignupsPage> {
  const page = pageNumber(firstOf(search.page));
  const sort = parseSort<SignupSort>(SIGNUP_SORTS, "at", firstOf(search.sort), firstOf(search.dir));
  // Two of a name, or at a time, in the order they signed up, so a page holds the same rows each time it's opened.
  const order =
    sort.key === "name" ? `f.name COLLATE english ${sort.dir}, s.id` : `f.created_at ${sort.dir}, s.id ${sort.dir}`;
  const [rows, [{ total }]] = await Promise.all([
    query<SignupRow>(
      `SELECT s.id::int AS id, k.supporter_id::int AS supporter, f.name, f.created_at AS at, s.bed,
         (SELECT array_agg(night::text ORDER BY night) FROM unnest(s.nights) AS night) AS nights,${STANDING}
       FROM conference_signups s
       JOIN form_entries f ON f.id = s.entry_id
       JOIN supporter_links k ON k.form_entry_id = f.id
       WHERE s.conference_id = $1
       ORDER BY ${order}
       LIMIT $2 OFFSET $3`,
      [id, pageSize, (page - 1) * pageSize],
    ),
    query<{ total: number }>("SELECT count(*)::int AS total FROM conference_signups WHERE conference_id = $1", [id]),
  ]);
  return {
    signups: rows.map(({ luma, asked, ...row }) => ({ ...row, events: eventStatuses({ luma, asked }) })),
    total,
    sort,
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    pageSize,
  };
}

/** A page of conference `id`'s sign-ups for its page, for staff who see supporters (`people`): null for those who don't. */
export async function signupsToShow(id: number, people: boolean, search?: SignupsSearch): Promise<SignupsPage | null> {
  return people ? listSignups(id, search) : null;
}

/**
 * How conference `id`'s sign-ups stand (SignupCounts). A sign-up waits for
 * a place while Luma has its supporter waiting for approval at one of the
 * conference's events and going to it under no other address; or, until
 * the import has their registration there, while the form's asking Luma
 * was taken for an event that needs approval. That's what its row says of
 * the event (eventStatuses).
 */
export async function signupCounts(id: number): Promise<SignupCounts> {
  const [counts] = await query<SignupCounts>(
    `SELECT count(*)::int AS "signedUp", count(*) FILTER (WHERE s.bed = 'waiting')::int AS beds,
       count(*) FILTER (WHERE EXISTS (
           SELECT 1 FROM supporter_links u JOIN luma_guests g ON g.user_id = u.luma_user_id
             JOIN conference_events ce ON ce.luma_event_id = g.event_id AND ce.conference_id = s.conference_id
           WHERE u.supporter_id = k.supporter_id AND g.removed_at IS NULL AND g.approval_status = 'pending_approval'
             AND NOT EXISTS (
               SELECT 1 FROM supporter_links u2 JOIN luma_guests g2 ON g2.user_id = u2.luma_user_id
               WHERE u2.supporter_id = k.supporter_id AND g2.event_id = g.event_id AND g2.removed_at IS NULL
                 AND g2.approval_status = 'approved'))
         OR EXISTS (
           SELECT 1 FROM form_entry_luma l JOIN luma_events e ON e.id = l.event_id
           WHERE l.entry_id = f.id AND l.status = 'added' AND e.require_approval
             AND NOT EXISTS (
               SELECT 1 FROM supporter_links u JOIN luma_guests g ON g.user_id = u.luma_user_id
               WHERE u.supporter_id = k.supporter_id AND g.event_id = l.event_id AND g.removed_at IS NULL)))::int AS places
     FROM conference_signups s
     JOIN form_entries f ON f.id = s.entry_id
     JOIN supporter_links k ON k.form_entry_id = f.id
     WHERE s.conference_id = $1`,
    [id],
  );
  return counts;
}

/** A supporter's sign-up as the query gives it: its conference's events' starts as text, and where it stands as a sign-up's row has it. */
type SupporterSignupRow = Omit<SupporterSignup, "events" | "conference"> &
  Pick<SignupRow, "luma" | "asked"> & {
    conference: Omit<SupporterSignup["conference"], "events"> & {
      events: (Omit<SupporterSignup["conference"]["events"][number], "startAt"> & { startAt: string })[];
    };
  };

/**
 * Supporter `id`'s sign-ups to conferences, newest first: each with its
 * conference's events still on Luma, soonest first, and where the supporter
 * stands for them (STANDING).
 */
export async function signupsOf(id: number): Promise<SupporterSignup[]> {
  const rows = await query<SupporterSignupRow>(
    `SELECT json_build_object('slug', c.slug, 'name', c.name, 'events',
         (SELECT coalesce(json_agg(json_build_object('id', e.id, 'name', e.name, 'url', 'https://luma.com/' || e.url,
             'startAt', e.start_at) ORDER BY e.start_at, e.id), '[]')
            FROM conference_events ce JOIN luma_events e ON e.id = ce.luma_event_id
           WHERE ce.conference_id = c.id AND e.removed_at IS NULL)) AS conference,
       f.created_at AS at, s.bed,
       (SELECT array_agg(night::text ORDER BY night) FROM unnest(s.nights) AS night) AS nights,
       s.hotel_confirmed_at AS "hotelConfirmedAt",${STANDING}
     FROM supporter_links k
     JOIN conference_signups s ON s.entry_id = k.form_entry_id
     JOIN form_entries f ON f.id = s.entry_id
     JOIN conferences c ON c.id = s.conference_id
     WHERE k.supporter_id = $1
     ORDER BY f.created_at DESC, s.id DESC`,
    [id],
  );
  return rows.map(({ luma, asked, conference, ...row }) => ({
    ...row,
    conference: {
      ...conference,
      events: conference.events.map((event) => ({ ...event, startAt: new Date(event.startAt) })),
    },
    events: eventStatuses({ luma, asked }),
  }));
}
