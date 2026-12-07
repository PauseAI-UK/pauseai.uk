import "server-only";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { defineKind, ended, notify } from "@/lib/email/notify.server";
import { conferenceOf } from "@/lib/email/notification-lookups.server";
import { watch } from "@/lib/email/watchers.server";
import { refused, type FormResult } from "@/lib/form-result";
import { orFallback } from "@/lib/server/outside-services/fallback.server";
import { lumaProblems } from "@/lib/server/outside-services/luma-copy";
import { decideLumaGuest } from "@/lib/server/outside-services/luma-guests.server";
import { conferenceCopy } from "./copy";
import type { SignupAnswer } from "./signups";
import { reviewHref, type PlaceDecision, type PlaceReview, type WaitingPerson, type WaitingPlace } from "./waiting";

// The people waiting for staff at a conference: a place at one of its
// events that needs approval, which Luma holds as pending, whether they
// asked by the conference's form or on Luma itself; or a bed, which only
// the form asks for. Staff decide each on the conference's review. For a
// place the site tells Luma, which emails the guest; for a bed the site
// emails them itself (./beds.server.ts). A notification for each conference
// with anyone waiting counts the people, each once, for those watching it,
// counted again after each decision and in each sweep, which finds those the
// Luma import brought.

/**
 * Luma's guests waiting for a place at the events of the conference whose
 * ID is `conference`, but those whose supporter is going to the same event
 * under another address. `g` is the guest, `e` the event, `p` the guest's
 * Luma user and `k` their supporter's link, if the site has made one.
 */
const pendingAt = (conference: string) => `luma_guests g
  JOIN conference_events ce ON ce.luma_event_id = g.event_id AND ce.conference_id = ${conference}
  JOIN luma_events e ON e.id = g.event_id
  JOIN luma_people p ON p.user_id = g.user_id
  LEFT JOIN supporter_links k ON k.luma_user_id = g.user_id
  WHERE g.approval_status = 'pending_approval' AND g.removed_at IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM supporter_links u JOIN luma_guests g2 ON g2.user_id = u.luma_user_id
      WHERE u.supporter_id = k.supporter_id AND g2.event_id = g.event_id AND g2.removed_at IS NULL
        AND g2.approval_status = 'approved')`;

type PlaceRow = WaitingPlace & { at: Date; name: string; supporter: number | null; user: string };
type SignupRow = { id: number; supporter: number; name: string; at: Date; bed: boolean; answers: SignupAnswer[] };
/** What someone has done with us, as a person waiting carries it. */
type History = Pick<
  WaitingPerson,
  "events" | "letters" | "member" | "firstSeen" | "lastActive" | "firstSource" | "notes"
>;

/** The history of someone the site hasn't linked to a supporter yet: nothing. */
const NO_HISTORY: History = {
  events: 0,
  letters: 0,
  member: false,
  firstSeen: null,
  lastActive: null,
  firstSource: null,
  notes: 0,
};

/**
 * Everyone waiting for staff at conference `id`, who asked first first:
 * each with the places they wait for, whether they wait for a bed, their
 * answers to its form but those everyone gives (SignupAnswer's `fixed`), and what they've done with us, as the supporters
 * list last counted it: their events and letters, whether they're a member,
 * when they were first and last active and what they first came by, and
 * how many notes staff have written.
 */
export async function waitingFor(id: number): Promise<WaitingPerson[]> {
  const places = await query<PlaceRow>(
    `SELECT g.id AS guest, g.event_id AS event, e.name AS "eventName", e.start_at AS "startAt", g.registered_at AS at,
       coalesce(nullif(p.name, ''), p.email) AS name, p.email, k.supporter_id::int AS supporter, g.user_id AS user
     FROM ${pendingAt("$1")}
     ORDER BY g.registered_at, g.id`,
    [id],
  );
  const signups = await query<SignupRow>(
    `SELECT s.id::int AS id, k.supporter_id::int AS supporter, f.name, f.created_at AS at, s.bed IS NOT DISTINCT FROM 'waiting' AS bed,
       coalesce((SELECT json_agg(json_build_object('question', a ->> 'question', 'answer', a ->> 'answer'))
         FROM jsonb_array_elements(s.answers) a WHERE a ->> 'form' = 'signup' AND a ->> 'fixed' IS NULL), '[]') AS answers
     FROM conference_signups s JOIN form_entries f ON f.id = s.entry_id
     JOIN supporter_links k ON k.form_entry_id = f.id
     WHERE s.conference_id = $1 AND (s.bed = 'waiting' OR k.supporter_id = ANY($2::bigint[]))
     ORDER BY f.created_at, s.id`,
    [id, places.flatMap((place) => (place.supporter === null ? [] : [place.supporter]))],
  );
  const rows = await query<History & { supporter: number }>(
    `SELECT s.id::int AS supporter, s.events, s.letters, s.member, s.first_seen_at AS "firstSeen",
       s.last_active_at AS "lastActive",
       (SELECT c.source FROM supporter_contact c WHERE c.supporter_id = s.id ORDER BY c.at NULLS LAST LIMIT 1)
         AS "firstSource",
       (SELECT count(*)::int FROM notes n WHERE n.supporter_id = s.id) AS notes
     FROM supporters_listed s WHERE s.id = ANY($1::bigint[])`,
    [[...places.flatMap((place) => place.supporter ?? []), ...signups.map((signup) => signup.supporter)]],
  );
  const history = new Map(rows.map(({ supporter, ...done }) => [supporter, done]));
  const people = new Map<string, WaitingPerson>();
  const personOf = (key: string, from: { name: string; at: Date; supporter: number | null }): WaitingPerson => {
    const known = people.get(key);
    if (known) return known;
    const done = (from.supporter !== null && history.get(from.supporter)) || NO_HISTORY;
    const person: WaitingPerson = {
      key,
      supporter: from.supporter,
      name: from.name,
      since: from.at,
      ...done,
      places: [],
      bed: false,
      signedUp: false,
      signup: null,
      answers: [],
    };
    people.set(key, person);
    return person;
  };
  // Someone can sign up more than once, under other addresses their
  // supporter joins: the sign-up whose bed waits is theirs on the review, as
  // deciding the bed decides it; otherwise their latest.
  for (const signup of signups) {
    const person = personOf(`s${signup.supporter}`, signup);
    if (!person.bed)
      Object.assign(person, { bed: signup.bed, signedUp: true, signup: signup.id, answers: signup.answers });
  }
  for (const { guest, event, eventName, startAt, email, ...place } of places) {
    const person = personOf(place.supporter === null ? `u${place.user}` : `s${place.supporter}`, place);
    person.places.push({ guest, event, eventName, startAt, email });
    if (place.at < person.since) person.since = place.at;
  }
  // Sorting keeps the order they were found in for two who asked at once.
  return [...people.values()].sort((a, b) => a.since.getTime() - b.since.getTime());
}

/**
 * Conference `id`'s review of places and beds (PlaceReview): those waiting
 * for either, at the one `who` names, by their key, or the first, where
 * `who` names nobody still waiting.
 */
export async function reviewOf(id: number, who?: string): Promise<PlaceReview> {
  const queue = (await waitingFor(id)).filter((person) => person.places.length > 0 || person.bed);
  const at = Math.max(
    0,
    queue.findIndex((person) => person.key === who),
  );
  const step = (by: number) => (queue.length > 1 ? queue[(at + by + queue.length) % queue.length] : null);
  return { queue, person: queue[at] ?? null, position: at + 1, previous: step(-1), next: step(1) };
}

/** Conference `id`'s review of places at `who` (reviewOf), for staff who see supporters (`people`): null for those who don't. */
export async function reviewToShow(id: number, people: boolean, who: string): Promise<PlaceReview | null> {
  return people ? reviewOf(id, who) : null;
}

/**
 * How many people wait for a place at the events of the conference whose ID
 * is `conference`, in SQL (pendingAt), such as `c.id` in a query of
 * conferences.
 */
export const placesWaitingAt = (conference: string) =>
  `(SELECT count(DISTINCT coalesce(k.supporter_id::text, g.user_id))::int FROM ${pendingAt(conference)})`;

/**
 * How many people have signed up for the conference whose ID is
 * `conference`, in SQL: by its form, or on Luma for one of its events,
 * going or waiting, each person once, by their supporter, or their Luma
 * user where the site has linked them to none.
 */
export const signedUpAt = (conference: string) => `(SELECT count(DISTINCT who)::int FROM (
    SELECT coalesce(k.supporter_id::text, g.user_id) AS who FROM luma_guests g
      JOIN conference_events ce ON ce.luma_event_id = g.event_id AND ce.conference_id = ${conference}
      LEFT JOIN supporter_links k ON k.luma_user_id = g.user_id
      WHERE g.removed_at IS NULL AND g.approval_status <> 'declined'
    UNION SELECT k.supporter_id::text FROM conference_signups s JOIN supporter_links k ON k.form_entry_id = s.entry_id
      WHERE s.conference_id = ${conference}
  ) signed)`;

/**
 * How many people wait for staff at the conference whose ID is
 * `conference`, in SQL: for a place (pendingAt), a bed, or both, each
 * person once, as the review's queue holds them.
 */
const peopleWaitingAt = (conference: string) => `(SELECT count(DISTINCT who)::int FROM (
    SELECT coalesce(k.supporter_id::text, g.user_id) AS who FROM ${pendingAt(conference)}
    UNION SELECT k.supporter_id::text FROM conference_signups s JOIN supporter_links k ON k.form_entry_id = s.entry_id
      WHERE s.conference_id = ${conference} AND s.bed = 'waiting'
  ) waiting)`;

/** How many people wait for a place at one of conference `id`'s events (pendingAt). */
export async function placesWaiting(id: number): Promise<number> {
  const [{ people }] = await query<{ people: number }>(`SELECT ${placesWaitingAt("$1")} AS people`, [id]);
  return people;
}

/** The notification of a conference's people waiting for a place or a bed: its name and a link to its review. */
export const conferenceWaiting = defineKind({
  kind: "conference-waiting",
  look: conferenceOf,
  words: (conference) => ({
    title: conferenceCopy.waitingNotification.title(conference.name),
    detail: conferenceCopy.waitingNotification.detail,
    action: conferenceCopy.waitingNotification.action,
    href: reviewHref(conference.slug),
  }),
  sweep: (_open, request) => countConferenceWaiting(request),
});

/**
 * Counts each conference's people waiting for a place or a bed
 * (peopleWaitingAt): opening a notification for one with any, emailed with
 * links to the site `request` came to; updating how many for one open; and
 * ending those of conferences with none left.
 */
export async function countConferenceWaiting(request: Request | undefined): Promise<void> {
  const waiting = await query<{ id: number; people: number }>(
    `SELECT c.id::int AS id,
       ${peopleWaitingAt("c.id")} AS people
     FROM conferences c ORDER BY c.id`,
  );
  for (const { id, people } of waiting) {
    if (people > 0) await notify(conferenceWaiting, { conference: id }, { people }, request);
    else await ended("conference-waiting", { conference: id });
  }
}

/**
 * Approves or declines `guest`'s place at `event`, one of conference
 * `slug`'s events, for staff member `by`: tells Luma, which emails the
 * guest, keeps Luma's new status till the next import reads it, logs it,
 * starts `by` watching the conference, and counts its people waiting again.
 * Refused for a guest no longer waiting there, and when Luma won't take it.
 */
export async function decidePlace(
  slug: string,
  guest: string,
  event: string,
  decision: PlaceDecision,
  by: string,
): Promise<FormResult<"gone" | "luma">> {
  const [waiting] = await query<{ conference: number }>(
    `SELECT c.id::int AS conference FROM conferences c
     JOIN conference_events ce ON ce.conference_id = c.id AND ce.luma_event_id = $2
     JOIN luma_guests g ON g.event_id = ce.luma_event_id AND g.id = $3
     WHERE c.slug = $1 AND g.approval_status = 'pending_approval' AND g.removed_at IS NULL`,
    [slug, event, guest],
  );
  if (!waiting) return refused("gone");
  const told = await orFallback(lumaProblems.lumaRefusedDecision(), false, async () => {
    await decideLumaGuest(event, guest, decision);
    return true;
  });
  if (!told) return refused("luma");
  await query("UPDATE luma_guests SET approval_status = $2, changed_at = now() WHERE id = $1", [guest, decision]);
  await logChange(by, "decide conference place", { slug, guest, event, decision });
  await watch({ conference: waiting.conference }, by, "decided");
  await countConferenceWaiting(undefined);
  return { ok: true };
}
