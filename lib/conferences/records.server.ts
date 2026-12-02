import "server-only";
import { cache } from "react";
import { watch } from "@/lib/email/watchers.server";
import { listEvents, withoutEmails, type StaffEvent } from "@/lib/events/staff-events-list.server";
import { now } from "@/lib/now";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";
import type { ConferenceFields } from "./conferences";

// The conferences staff make (conferences), and each one's events
// (conference_events), which are rows of the Luma import's. Everything
// about an event, its guests too, is read from the import's tables each
// time, so a conference's page says what Luma says now. Each conference
// made or changed is logged, and whoever makes one starts watching it.

/** A conference in the list of them: how many events it has, and when its first and last start, none while it has no events. */
export type ConferenceSummary = {
  slug: string;
  name: string;
  events: number;
  firstStart: Date | null;
  lastStart: Date | null;
};

/** Every conference, the one whose events start latest first, and before them any with no events yet, newest first. */
export async function listConferences(): Promise<ConferenceSummary[]> {
  return query<ConferenceSummary>(
    `SELECT c.slug, c.name, count(e.id)::int AS events, min(e.start_at) AS "firstStart", max(e.start_at) AS "lastStart"
     FROM conferences c
       LEFT JOIN conference_events ce ON ce.conference_id = c.id
       LEFT JOIN luma_events e ON e.id = ce.luma_event_id
     GROUP BY c.id ORDER BY min(e.start_at) DESC NULLS FIRST, c.id DESC`,
  );
}

/** One of a conference's events, as the events list has it, with how many guests wait for a host's approval. */
export type ConferenceEvent = StaffEvent & { pending: number };

/** A conference, for its page: its nights, as yyyy-mm-dd in order, and its events, soonest first. */
export type ConferencePage = { id: number; slug: string; name: string; nights: string[]; events: ConferenceEvent[] };

type ConferenceRow = { id: number; slug: string; name: string; nights: string[]; events: string[] };

/** The conference with `slug`, and its events' IDs. */
async function conferenceRow(slug: string): Promise<ConferenceRow | undefined> {
  const [row] = await query<ConferenceRow>(
    `SELECT c.id::int AS id, c.slug, c.name,
       ARRAY(SELECT night::text FROM unnest(c.nights) AS night ORDER BY night) AS nights,
       ARRAY(SELECT ce.luma_event_id FROM conference_events ce WHERE ce.conference_id = c.id ORDER BY ce.luma_event_id) AS events
     FROM conferences c WHERE c.slug = $1`,
    [slug],
  );
  return row;
}

/** The conference with `slug`, with its events; undefined for none. Once a request. */
export const conferencePage = cache(async function conferencePage(slug: string): Promise<ConferencePage | undefined> {
  const row = await conferenceRow(slug);
  if (!row) return undefined;
  const [events, waiting] = await Promise.all([
    listEvents(row.events),
    query<{ id: string; pending: number }>(
      `SELECT event_id AS id, count(*)::int AS pending FROM luma_guests
       WHERE event_id = ANY($1) AND approval_status = 'pending_approval' AND removed_at IS NULL GROUP BY event_id`,
      [row.events],
    ),
  ]);
  const pending = new Map(waiting.map((event) => [event.id, event.pending]));
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    nights: row.nights,
    events: events.map((event) => ({ ...withoutEmails(event), pending: pending.get(event.id) ?? 0 })),
  };
});

/** A conference as its form edits it: what staff gave it, and its slug, which stays. */
export type EditableConference = ConferenceFields & { slug: string };

/** The conference with `slug`, as its form edits it; undefined for none. */
export async function conferenceToEdit(slug: string): Promise<EditableConference | undefined> {
  const row = await conferenceRow(slug);
  return row && { slug: row.slug, name: row.name, nights: row.nights, events: row.events };
}

/** An event a conference's form offers: its name and when it starts. */
export type EventChoice = { id: string; name: string; startAt: Date };

/**
 * The events a conference's form offers: ours on Luma that are still to
 * come, and `chosen`, those the conference has already, whenever they
 * were. Soonest first.
 */
export async function eventsToChoose(chosen: string[] = []): Promise<EventChoice[]> {
  return query<EventChoice>(
    `SELECT id, name, start_at AS "startAt" FROM luma_events
     WHERE access = 'manage' AND ((removed_at IS NULL AND start_at >= $1) OR id = ANY($2))
     ORDER BY start_at, id`,
    [now(), chosen],
  );
}

/** Makes conference `id`'s events `events`, and no others. */
async function setEvents(id: number, events: string[], db: Queryable): Promise<void> {
  await query(
    "DELETE FROM conference_events WHERE conference_id = $1 AND NOT luma_event_id = ANY($2)",
    [id, events],
    db,
  );
  await query(
    `INSERT INTO conference_events (conference_id, luma_event_id)
     SELECT $1, event FROM unnest($2::text[]) AS event ON CONFLICT DO NOTHING`,
    [id, events],
    db,
  );
}

/**
 * Makes a conference with `slug` by `by`, who starts watching it, and logs
 * it. Refused when a conference has the slug already. An event Luma's
 * import doesn't have, which the form never offers, is thrown on by the
 * table's foreign key.
 */
export async function createConference(
  slug: string,
  fields: ConferenceFields,
  by: string,
): Promise<{ saved: true } | { saved: false; reason: "slug-taken" }> {
  return transaction(async (db) => {
    const [made] = await query<{ id: number }>(
      `INSERT INTO conferences (slug, name, nights, created_by) VALUES ($1, $2, $3::date[], lower($4))
       ON CONFLICT (slug) DO NOTHING RETURNING id::int AS id`,
      [slug, fields.name, fields.nights, by],
      db,
    );
    if (!made) return { saved: false, reason: "slug-taken" };
    await setEvents(made.id, fields.events, db);
    await logChange(by, "add conference", { slug, ...fields }, db);
    await watch({ conference: made.id }, by, "created", db);
    return { saved: true };
  });
}

/** Changes the name, nights and events of the conference with `slug`, as `by`, and logs it. Refused for one that's gone. */
export async function editConference(
  slug: string,
  fields: ConferenceFields,
  by: string,
): Promise<{ saved: true } | { saved: false; reason: "gone" }> {
  return transaction(async (db) => {
    const [row] = await query<{ id: number }>(
      "UPDATE conferences SET name = $2, nights = $3::date[] WHERE slug = $1 RETURNING id::int AS id",
      [slug, fields.name, fields.nights],
      db,
    );
    if (!row) return { saved: false, reason: "gone" };
    await setEvents(row.id, fields.events, db);
    await logChange(by, "edit conference", { slug, ...fields }, db);
    return { saved: true };
  });
}
