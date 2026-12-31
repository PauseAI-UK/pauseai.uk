import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { GUEST_STATUSES } from "@/lib/events/guests";
import { now } from "@/lib/now";
import { notify } from "@/lib/email/notify.server";
import { defineKind, ended, type OpenNotification } from "@/lib/notifications/records.server";
import { watch } from "@/lib/notifications/watchers.server";
import { refused, type FormResult } from "@/lib/form-result";
import { orFallback } from "@/lib/server/outside-services/fallback.server";
import { lumaProblems } from "@/lib/server/outside-services/luma-copy";
import { decideLumaGuest } from "@/lib/server/outside-services/luma-guests.server";
import { conferenceCopy } from "./copy";
import { guestsOf, placesWaitingAt, registrationsAt, waitingCountAt, waitsAt } from "./registrations.server";
import {
  reviewHref,
  type BigEventPlace,
  type PlaceDecision,
  type PlaceReview,
  type WaitingPerson,
  type WaitingPlace,
} from "./waiting";

// The registrations waiting for staff at a conference
// (./registrations.server.ts): for a place at one of its events that needs
// approval, which Luma holds as pending, whether they asked by the
// conference's form or on Luma itself; or for a bed, which only the form
// asks for. Staff decide each on the conference's review. For a place the
// site tells Luma, which emails the guest; for a bed the site emails them
// itself (./beds.server.ts). A notification for each conference with any
// waiting counts them, for those watching it, counted again after each
// decision and in each sweep, which finds those the Luma import brought.

/** A conference's slug and name. */
async function conferenceOf({ conferenceId }: OpenNotification) {
  const [conference] = await query<{ id: number; slug: string; name: string }>(
    "SELECT id::int, slug, name FROM conferences WHERE id = $1",
    [conferenceId],
  );
  return conference;
}

/** A registration waiting, as the query gives it: when its form was sent, null for a Luma user. */
type WaitingRow = Pick<WaitingPerson, "key" | "supporter" | "signup" | "name" | "email" | "bed" | "answers"> & {
  sent: Date | null;
};
/** A place a registration waits for, as the query gives it: whose, and when it was registered for. */
type PlaceRow = WaitingPlace & { key: string; at: Date };
/** Where a registration stands for a big event to come, as the query gives it: whose. */
type BigEventRow = BigEventPlace & { key: string };
/** What someone has done with us, as a registration waiting carries its supporter's. */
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
 * Every registration waiting for staff at conference `id` (waitsAt), who
 * asked first first, by when they sent the form or registered for a place
 * they wait for, whichever was sooner: each with its address, the places
 * it waits for, whether it waits for a bed, its answers to the form but
 * those everyone gives (SignupAnswer's `fixed`), and what its supporter has
 * done with us, as the supporters list last counted it: their events and
 * letters, whether they're a member, when they were first and last active
 * and what they first came by, and how many notes staff have written; and
 * where they stand for each big event to come (bigEventsOf).
 */
export async function waitingFor(id: number): Promise<WaitingPerson[]> {
  const [rows, places, bigEvents] = await Promise.all([
    query<WaitingRow>(
      `SELECT r.key, r.supporter, r.signup, r.email, coalesce(f.name, nullif(p.name, ''), r.email) AS name,
         f.created_at AS sent, coalesce(s.bed = 'waiting', false) AS bed,
         coalesce((SELECT json_agg(json_build_object('question', a ->> 'question', 'answer', a ->> 'answer'))
           FROM jsonb_array_elements(s.answers) a WHERE a ->> 'form' = 'signup' AND a ->> 'fixed' IS NULL), '[]') AS answers
       FROM ${registrationsAt("$1")} r
       LEFT JOIN conference_signups s ON s.id = r.signup
       LEFT JOIN form_entries f ON f.id = r.entry
       LEFT JOIN luma_people p ON p.user_id = r.usr
       WHERE ${waitsAt("$1", "r")}`,
      [id],
    ),
    query<PlaceRow>(
      `SELECT r.key, g.id AS guest, g.event_id AS event, e.name AS "eventName", e.start_at AS "startAt",
         g.registered_at AS at
       FROM ${registrationsAt("$1")} r
       CROSS JOIN LATERAL (SELECT g.id, g.event_id, g.registered_at FROM ${guestsOf("$1", "r")}
         AND g.approval_status = 'pending_approval') g
       JOIN luma_events e ON e.id = g.event_id
       ORDER BY g.registered_at, g.id`,
      [id],
    ),
    bigEventsOf(id),
  ]);
  const supporters = rows.flatMap((row) => row.supporter ?? []);
  const known = await query<History & { supporter: number }>(
    `SELECT s.id::int AS supporter, s.events, s.letters, s.member, s.first_seen_at AS "firstSeen",
       s.last_active_at AS "lastActive",
       (SELECT c.source FROM supporter_contact c WHERE c.supporter_id = s.id ORDER BY c.at NULLS LAST LIMIT 1)
         AS "firstSource",
       (SELECT count(*)::int FROM notes n WHERE n.supporter_id = s.id) AS notes
     FROM supporters_listed s WHERE s.id = ANY($1::bigint[])`,
    [supporters],
  );
  const history = new Map(known.map(({ supporter, ...done }) => [supporter, done]));
  const theirs = Map.groupBy(places, (place) => place.key);
  const big = Map.groupBy(bigEvents, (place) => place.key);
  return rows
    .map(({ sent, ...row }): WaitingPerson => {
      const own = theirs.get(row.key) ?? [];
      // Their places come soonest registered first.
      const asked = [...(sent ? [sent] : []), ...own.slice(0, 1).map((place) => place.at)];
      return {
        ...row,
        ...((row.supporter !== null && history.get(row.supporter)) || NO_HISTORY),
        since: asked.reduce((soonest, at) => (at < soonest ? at : soonest)),
        places: own.map(({ guest, event, eventName, startAt }) => ({ guest, event, eventName, startAt })),
        bigEvents: (big.get(row.key) ?? []).map(({ event, eventName, startAt, status }) => ({
          event,
          eventName,
          startAt,
          status,
        })),
      };
    })
    .sort((a, b) => a.since.getTime() - b.since.getTime() || a.key.localeCompare(b.key));
}

/**
 * Big events no one plans around, by their Luma IDs: the Global Pause
 * Achieved Party (https://luma.com/event/evt-BU1BvPxeYPQb6cw), whose date
 * stands in for whenever a pause comes.
 */
const BIG_EVENTS_LEFT_OUT: readonly string[] = ["evt-BU1BvPxeYPQb6cw"];

/**
 * Where each registration waiting at conference `id` stands for each big
 * event to come: those with the organisation's tag for big events on Luma
 * (EventSettings in lib/organisations.ts), still there, but the
 * conference's own and those no one plans around (BIG_EVENTS_LEFT_OUT),
 * soonest first. Their guest is found under any Luma user with their
 * address, or linked to their supporter; of two, the furthest on, as an
 * event's page orders guests (GUEST_STATUSES).
 */
async function bigEventsOf(id: number): Promise<BigEventRow[]> {
  return query<BigEventRow>(
    `SELECT r.key, e.id AS event, e.name AS "eventName", e.start_at AS "startAt",
       (SELECT g.approval_status FROM luma_guests g
        WHERE g.event_id = e.id AND g.removed_at IS NULL
          AND (g.user_id = ANY(r.users)
            OR g.user_id IN (SELECT k.luma_user_id FROM supporter_links k WHERE k.supporter_id = r.supporter))
        ORDER BY array_position($5::text[], g.approval_status) LIMIT 1) AS status
     FROM ${registrationsAt("$1")} r
     CROSS JOIN luma_events e
     WHERE ${waitsAt("$1", "r")} AND $2 = ANY(e.tags) AND e.removed_at IS NULL AND e.start_at > $3
       AND e.id <> ALL($4::text[])
       AND e.id NOT IN (SELECT ce.luma_event_id FROM conference_events ce WHERE ce.conference_id = $1)
     ORDER BY e.start_at, e.id`,
    [id, (await currentOrganisation()).events.bigEventsTag, now(), BIG_EVENTS_LEFT_OUT, GUEST_STATUSES],
  );
}

/**
 * Conference `id`'s review of places and beds (PlaceReview): those waiting
 * for either, at the one `who` names, by their key, or the first, where
 * `who` names nobody still waiting.
 */
export async function reviewOf(id: number, who?: string): Promise<PlaceReview> {
  const queue = await waitingFor(id);
  const at = Math.max(
    0,
    queue.findIndex((person) => person.key === who),
  );
  const step = (by: number) => (queue.length > 1 ? queue[(at + by + queue.length) % queue.length] : null);
  return { queue, person: queue[at] ?? null, position: at + 1, previous: step(-1), next: step(1) };
}

/** How many registrations wait for a place at one of conference `id`'s events (placesWaitingAt). */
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
    href: reviewHref(conference.id),
  }),
  sweep: () => countConferenceWaiting(),
});

/**
 * Counts each conference's registrations waiting for a place or a bed
 * (waitingCountAt): opening a notification for one with any; updating how
 * many for one open; and ending those of conferences with none left.
 */
export async function countConferenceWaiting(): Promise<void> {
  // There are only ever a few conferences, so each is counted alone.
  const conferences = await query<{ id: number }>("SELECT id::int AS id FROM conferences ORDER BY id");
  for (const { id } of conferences) {
    const [{ people }] = await query<{ people: number }>(`SELECT ${waitingCountAt("$1")} AS people`, [id]);
    if (people > 0) await notify(conferenceWaiting, { conference: id }, { people });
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
  await countConferenceWaiting();
  return { ok: true };
}
