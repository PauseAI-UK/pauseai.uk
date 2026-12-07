import "server-only";
import { query } from "@/lib/server/db.server";

// Everyone signed up for a conference, a row for each registration, as an
// event's page has a row for each of Luma's guests: a sign-up by the
// conference's form, with the Luma guests under the address it gave; or a
// Luma user who registered for one of its events without the form. Each is
// linked to its supporter where the site has made one, but a supporter
// with two addresses has two rows, so nothing has to choose between them.
// Every list and count of a conference's people reads these, so they agree
// (docs/domain-concepts.md, "Conferences").

/**
 * The sign-up to conference `c` that gave Luma user `p`'s address, in SQL:
 * its ID, or null for one who registered without the form. The form
 * refuses a second sign-up from an address, so there's one at most.
 */
const signupOf = (c: string, p: string) =>
  `(SELECT s.id FROM conference_signups s JOIN form_entries f ON f.id = s.entry_id
    WHERE s.conference_id = ${c} AND lower(trim(f.email)) = ${p}.email)`;

/**
 * Which registration at conference `c` Luma user `p`'s guests belong to,
 * in SQL, as registrationsAt keys it.
 */
const keyOf = (c: string, p: string) => `coalesce('f' || ${signupOf(c, p)}, 'u' || ${p}.user_id)`;

/** Conference `c`'s Luma guests still on Luma, to select from as `g`, with `p` their Luma user, and a WHERE a caller can add to. */
const guestsAt = (c: string) => `luma_guests g
    JOIN conference_events ce ON ce.luma_event_id = g.event_id AND ce.conference_id = ${c}
    JOIN luma_people p ON p.user_id = g.user_id
    WHERE g.removed_at IS NULL`;

/**
 * Conference `c`'s registrations, in SQL, to select from: `key`, `f` and the
 * sign-up's ID, or `u` and the Luma user's; `signup` and `entry`, the
 * sign-up and its form entry, null for a Luma user; `usr`, the Luma user,
 * null for a sign-up; `users`, the Luma users whose guests are its: the
 * Luma user's own, or for a sign-up, every one with its address; `email`,
 * the address, in lower case; and `supporter`, null where the site has
 * linked none. A Luma user counts while they have a guest at one of its
 * events still on Luma and not declined, unless a sign-up gave their
 * address.
 */
export const registrationsAt = (c: string) => `(
    SELECT 'f' || s.id AS key, s.id::int AS signup, s.entry_id AS entry, NULL::text AS usr,
      ARRAY(SELECT lp.user_id FROM luma_people lp WHERE lp.email = lower(trim(f.email))) AS users,
      lower(trim(f.email)) AS email,
      (SELECT min(k.supporter_id)::int FROM supporter_links k WHERE k.form_entry_id = s.entry_id) AS supporter
    FROM conference_signups s JOIN form_entries f ON f.id = s.entry_id
    WHERE s.conference_id = ${c}
    UNION ALL
    SELECT 'u' || p.user_id, NULL, NULL, p.user_id, ARRAY[p.user_id], p.email,
      (SELECT min(k.supporter_id)::int FROM supporter_links k WHERE k.luma_user_id = p.user_id)
    FROM luma_people p
    WHERE p.user_id IN (SELECT g.user_id FROM ${guestsAt(c)} AND g.approval_status <> 'declined')
      AND ${signupOf(c, "p")} IS NULL
  )`;

/**
 * The guests of registration `r` (registrationsAt) at conference `c`'s
 * events, still on Luma, to select from as `g`, with a WHERE a caller can
 * add to.
 */
export const guestsOf = (c: string, r: string) => `luma_guests g
    JOIN conference_events ce ON ce.luma_event_id = g.event_id AND ce.conference_id = ${c}
    WHERE g.user_id = ANY(${r}.users) AND g.removed_at IS NULL`;

/** The keys of conference `c`'s registrations waiting for a place at one of its events, in SQL. */
const waitingForPlace = (c: string) => `SELECT ${keyOf(c, "p")} FROM ${guestsAt(c)}
    AND g.approval_status = 'pending_approval'`;

/** The keys of conference `c`'s sign-ups waiting for a bed, in SQL. */
const waitingForBed = (c: string) =>
  `SELECT 'f' || s.id FROM conference_signups s WHERE s.conference_id = ${c} AND s.bed = 'waiting'`;

/**
 * Whether registration `r` waits for staff at conference `c`, in SQL: for a
 * place at one of its events, a bed, or both.
 */
export const waitsAt = (c: string, r: string) => `${r}.key IN (${waitingForPlace(c)} UNION ${waitingForBed(c)})`;

/** How many have signed up for the conference whose ID is `c` (registrationsAt), in SQL, such as `c.id` in a query of conferences. */
export const signedUpAt = (c: string) => `((SELECT count(*) FROM conference_signups s WHERE s.conference_id = ${c})
    + (SELECT count(DISTINCT g.user_id) FROM ${guestsAt(c)} AND g.approval_status <> 'declined'
       AND ${signupOf(c, "p")} IS NULL))::int`;

/** How many of the conference whose ID is `c`'s registrations wait for a place, in SQL. */
export const placesWaitingAt = (c: string) => `(SELECT count(DISTINCT key)::int FROM (${waitingForPlace(c)}) w(key))`;

/** How many of the conference whose ID is `c`'s registrations wait for staff (waitsAt), in SQL. */
export const waitingCountAt = (c: string) =>
  `(SELECT count(*)::int FROM (${waitingForPlace(c)} UNION ${waitingForBed(c)}) w(key))`;

/** How a conference's registrations stand: how many have signed up, how many wait for a place, and how many sign-ups wait for a bed. */
export type RegistrationCounts = { signedUp: number; placesWaiting: number; bedsWaiting: number };

/** How conference `id`'s registrations stand (RegistrationCounts). */
export async function registrationCounts(id: number): Promise<RegistrationCounts> {
  const [counts] = await query<RegistrationCounts>(
    `SELECT ${signedUpAt("$1")} AS "signedUp", ${placesWaitingAt("$1")} AS "placesWaiting",
       (SELECT count(*)::int FROM (${waitingForBed("$1")}) b) AS "bedsWaiting"`,
    [id],
  );
  return counts;
}
