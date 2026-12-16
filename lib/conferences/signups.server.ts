import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { site } from "@/lib/content/pauseai-uk/site";
import { send } from "@/lib/email/sending.server";
import type { GuestStatus } from "@/lib/events/guests";
import { firstOf, pageNumber, type ParamValue } from "@/lib/list-params";
import { now } from "@/lib/now";
import { query, type Queryable } from "@/lib/server/db.server";
import { parseSort } from "@/lib/staff-sort";
import { takeSignup, type SignupTaking } from "@/lib/events/signup-form.server";
import type { Refused } from "@/lib/form-result";
import { addFormEntry, type EntryLuma } from "@/lib/supporters/form-entries.server";
import { FORMS, RETRY_REGISTERING_FOR, type EmailBoxForm, type RegisteringStatus } from "@/lib/supporters/forms";
import { conferenceEmailsCopy, conferenceProblems } from "./sent-copy";
import { guestsOf, registrationCounts, registrationsAt, signedUpAt } from "./registrations.server";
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
  type SignupAnswer,
  type SignupsPage,
  type SignupToDownload,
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
     WHERE s.conference_id = $1 AND f.email_lower = lower(trim($2)) LIMIT 1`,
    [id, email],
    db,
  );
  return rows.length > 0;
}

/** A sign-up to a conference that its form's check has passed. */
export type ConferenceKept = { conference: SignupConference; signup: NewSignup };

/** What a conference's form does once its check has passed, which every conference's does alike (conferenceTaking). */
export type ConferenceTaking<Kept extends ConferenceKept> = Omit<
  SignupTaking<Kept, SignupResult>,
  "onceEach" | "answer"
> & {
  onceEach: NonNullable<SignupTaking<Kept, Refused<"already">>["onceEach"]>;
  answer(kept: Kept, luma: EntryLuma[]): Promise<Extract<SignupResult, { ok: true }>>;
};

/**
 * What a conference's sign-up form `form` does once its check has passed
 * (takeSignup):
 *
 * - someone who has signed up for it already, by their email, is refused
 *   before Luma is asked;
 * - they're registered on Luma for each of its events they ticked;
 * - the sign-up is kept, whatever Luma said, with what it said for each
 *   event, and if that fails they get the error page, to send it again;
 * - they're emailed that we have their request, if they asked for a bed
 *   or Luma holds a place of theirs for approval, from our own address,
 *   and a way to lift "No bulk emails", if it stops what the box they
 *   ticked asked for (sendBulkNotice).
 */
export function conferenceTaking<Kept extends ConferenceKept>(form: EmailBoxForm): ConferenceTaking<Kept> {
  return {
    form,
    called: "conference",
    onceEach: {
      sentBefore: ({ conference, signup }, db) => signedUp(conference.id, signup.email, db),
      email: ({ signup }) => signup.email,
      answer: { ok: false, reason: "already" },
    },
    lumaEvents: ({ conference, signup }) =>
      conference.events.filter((event) => signup.events.includes(event.id)).map((event) => event.id),
    guest: ({ signup }) => ({
      name: signup.name,
      email: signup.email,
      postcode: signup.postcode,
      addressFirstLine: signup.addressFirstLine,
    }),
    lumaNotConfigured: conferenceProblems.lumaNotConfigured(),
    async keep({ conference, signup }, luma, db) {
      const at = now().toISOString();
      const kept: KeptAnswer[] = signup.answers.map((answer) => ({ form: "signup", at, ...answer }));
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
    },
    // The sign-up holds what Luma doesn't, its answers and the bed asked for, so if it isn't kept they're shown it
    // didn't work, to send it again.
    ifNotKept: "error",
    bulkNotice: FORMS[form].where,
    answer: async ({ conference, signup }, luma) => {
      const byId = new Map(conference.events.map((event) => [event.id, event]));
      const events = luma.map(({ eventId, status }) => ({ event: byId.get(eventId)!, status }));
      const days: SignupDay[] = events.map(({ event, status }) => ({
        event: event.id,
        status: dayStatus(status, event.requireApproval),
      }));
      const pending = events.filter((_, i) => days[i].status === "pending").map(({ event }) => event.name);
      const waiting = signup.bed || pending.length > 0;
      if (waiting) {
        // An email that doesn't go is reported where it's sent, and the sign-up stands.
        await send(
          {
            // From the address people write to us at, as a broadcast to supporters is, so a reply reaches someone.
            From: `${(await currentOrganisation()).name} <${site.contactEmail}>`,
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
      return { ok: true, days, waiting };
    },
  };
}

/**
 * Signs someone up for `conference`, from its form `form`, once their
 * sign-up is checked, as the form does (conferenceTaking).
 */
export function signUp(
  conference: SignupConference,
  form: EmailBoxForm,
  signup: NewSignup,
  request?: Request,
): Promise<SignupResult> {
  return takeSignup<ConferenceKept, SignupResult>(conferenceTaking(form), { conference, signup }, request);
}

/** A sign-up as the query gives it: `luma` is where Luma has them for each event, `asked` what the form asked of Luma. */
type SignupRow = Omit<ConferenceSignup, "events"> & {
  luma: { event: string; status: GuestStatus }[];
  asked: { event: string; status: RegisteringStatus; requireApproval: boolean; stillTrying: boolean }[];
};

/**
 * Where a sign-up stands for each event: as Luma has them, for an event the
 * import has them a guest of, else as the form asked and Luma answered.
 */
function eventStatuses(row: Pick<SignupRow, "luma" | "asked">): Record<string, SignupEventStatus> {
  const statuses: Record<string, SignupEventStatus> = {};
  for (const { event, status, requireApproval, stillTrying } of row.asked)
    statuses[event] = { from: "form", status: dayStatus(status, requireApproval, stillTrying) };
  for (const { event, status } of row.luma) statuses[event] = { from: "luma", status };
  return statuses;
}

/**
 * What the form asked of Luma for form entry `entry`, in SQL: for each
 * event, what Luma said, whether the event needs approval, and whether the
 * Luma import still tries again after a failure (RETRY_REGISTERING_FOR).
 */
const askedOf = (entry: string) => `(SELECT coalesce(json_agg(json_build_object('event', l.event_id, 'status', l.status,
            'requireApproval', e.require_approval,
            'stillTrying', fe.created_at > now() - '${RETRY_REGISTERING_FOR}'::interval)), '[]')
          FROM form_entry_luma l JOIN luma_events e ON e.id = l.event_id JOIN form_entries fe ON fe.id = l.entry_id
          WHERE l.entry_id = ${entry})`;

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
       ${askedOf("f.id")} AS asked`;

/** How many sign-ups a page of a conference's shows. */
const SIGNUPS_PAGE_SIZE = 100;

/** What a conference's page's URL says of its sign-ups: which page of them, and how they're sorted. */
export type SignupsSearch = { page?: ParamValue; sort?: ParamValue; dir?: ParamValue };

/**
 * A page of conference `id`'s registrations (registrationsAt), `pageSize`
 * to a page: each with its name and address, from its sign-up or its Luma
 * user; when it signed up, by the form or, for a Luma user, when they
 * first registered; its sign-up's bed and nights; and where it stands for
 * each of the conference's events (eventStatuses), as Luma has its guests,
 * of two for one event the one that's going last, to be the one said, or
 * as the form asked. As `search` sorts them, by name or by when they
 * signed up, newest first unless it says.
 */
export async function listSignups(
  id: number,
  search: SignupsSearch = {},
  pageSize = SIGNUPS_PAGE_SIZE,
): Promise<SignupsPage> {
  const page = pageNumber(firstOf(search.page));
  const sort = parseSort<SignupSort>(SIGNUP_SORTS, "at", firstOf(search.sort), firstOf(search.dir));
  // Two of a name, or at a time, by which they are, so a page holds the same rows each time it's opened.
  const order = sort.key === "name" ? `name COLLATE english ${sort.dir}, key` : `at ${sort.dir}, key ${sort.dir}`;
  const [rows, [{ total }], beds, [{ approved }]] = await Promise.all([
    query<SignupRow>(
      `SELECT * FROM (
         SELECT r.key, r.supporter, r.signup, r.email, coalesce(f.name, nullif(p.name, ''), r.email) AS name,
           coalesce(f.created_at, (SELECT min(g.registered_at) FROM ${guestsOf("$1", "r")})) AS at,
           s.bed, (SELECT array_agg(night::text ORDER BY night) FROM unnest(s.nights) AS night) AS nights,
           (SELECT coalesce(json_agg(json_build_object('event', g.event_id, 'status', g.approval_status)
               ORDER BY g.approval_status = 'approved', g.id), '[]') FROM ${guestsOf("$1", "r")}) AS luma,
           ${askedOf("r.entry")} AS asked
         FROM ${registrationsAt("$1")} r
         LEFT JOIN conference_signups s ON s.id = r.signup
         LEFT JOIN form_entries f ON f.id = r.entry
         LEFT JOIN luma_people p ON p.user_id = r.usr
       ) registered
       ORDER BY ${order}
       LIMIT $2 OFFSET $3`,
      [id, pageSize, (page - 1) * pageSize],
    ),
    query<{ total: number }>(`SELECT ${signedUpAt("$1")} AS total`, [id]),
    query<{ night: string; beds: number }>(
      `SELECT night::text, count(*)::int AS beds
       FROM conference_signups s CROSS JOIN unnest(s.nights) AS night
       WHERE s.conference_id = $1 AND s.bed = 'approved'
       GROUP BY night`,
      [id],
    ),
    query<{ approved: number }>(
      "SELECT count(*)::int AS approved FROM conference_signups WHERE conference_id = $1 AND bed = 'approved'",
      [id],
    ),
  ]);
  return {
    signups: rows.map(({ luma, asked, ...row }) => ({ ...row, events: eventStatuses({ luma, asked }) })),
    beds: Object.fromEntries(beds.map(({ night, beds }) => [night, beds])),
    approved,
    total,
    sort,
    page,
    pages: Math.max(1, Math.ceil(total / pageSize)),
    pageSize,
  };
}

/**
 * Every one of conference `id`'s sign-ups (listSignups), by name, for its
 * download (SignupToDownload).
 */
export async function signupsToDownload(id: number): Promise<SignupToDownload[]> {
  const [{ signups }, given] = await Promise.all([
    listSignups(id, { sort: "name" }, Number.MAX_SAFE_INTEGER),
    query<{ key: string; phone: string | null; answers: SignupAnswer[] }>(
      `SELECT 'f' || s.id AS key, f.phone,
         coalesce((SELECT json_agg(json_build_object('question', a ->> 'question', 'answer', a ->> 'answer'))
           FROM jsonb_array_elements(s.answers) a WHERE a ->> 'fixed' IS NULL), '[]') AS answers
       FROM conference_signups s JOIN form_entries f ON f.id = s.entry_id
       WHERE s.conference_id = $1`,
      [id],
    ),
  ]);
  const byKey = new Map(given.map(({ key, ...rest }) => [key, rest]));
  return signups.map((signup) => ({ phone: null, answers: [], ...signup, ...byKey.get(signup.key) }));
}

/**
 * How conference `id`'s sign-ups stand (SignupCounts): how many have signed
 * up, by its form or on Luma (signedUpAt), and how many sign-ups wait for a
 * bed, which only its form asks for.
 */
export async function signupCounts(id: number): Promise<SignupCounts> {
  const { signedUp, bedsWaiting } = await registrationCounts(id);
  return { signedUp, beds: bedsWaiting };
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
    `SELECT json_build_object('id', c.id, 'slug', c.slug, 'name', c.name, 'events',
         (SELECT coalesce(json_agg(json_build_object('id', e.id, 'name', e.name, 'url', 'https://luma.com/' || e.url,
             'startAt', e.start_at) ORDER BY e.start_at, e.id), '[]')
            FROM conference_events ce JOIN luma_events e ON e.id = ce.luma_event_id
           WHERE ce.conference_id = c.id AND e.removed_at IS NULL)) AS conference,
       f.created_at AS at, s.bed,
       (SELECT array_agg(night::text ORDER BY night) FROM unnest(s.nights) AS night) AS nights,${STANDING}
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
