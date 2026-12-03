// A made-up conference's events, for the flows about conferences: the days
// of a PauseCon, as the Luma import would have copied them from our calendar,
// and their guests.
import { runSql } from "@/scripts/fresh-database.mjs";

/** PauseCon's events on Luma: five over four days, all private for now, the panel's guests needing approval. */
export const PAUSECON = {
  saturday: { id: "evt-pausecon-saturday", name: "PauseCon: training and canvassing", at: "2027-02-27T10:00:00Z" },
  sunday: { id: "evt-pausecon-sunday", name: "PauseCon: talks and workshops", at: "2027-02-28T10:00:00Z" },
  panel: { id: "evt-pausecon-panel", name: "PauseCon: special guest panel", at: "2027-02-28T18:30:00Z" },
  monday: { id: "evt-pausecon-monday", name: "PauseCon: talks, workshops and posters", at: "2027-03-01T09:30:00Z" },
  lobby: { id: "evt-pausecon-lobby", name: "PauseCon: lobbying MPs in Parliament", at: "2027-03-02T11:00:00Z" },
} as const;

export type PauseConDay = keyof typeof PAUSECON;

/** Puts PauseCon's five events in a flow's database, as the Luma import would have. */
export function addPauseConEvents(database: string) {
  const rows = Object.entries(PAUSECON).map(
    ([day, event]) =>
      `('${event.id}', '${event.name}', '${event.id.slice(4)}', '${event.at}', 'manage', '{"address": "Friends House", "city": "London"}', 'offline',
        ARRAY['London'], 'private', ${day === "panel"})`,
  );
  runSql(
    database,
    `INSERT INTO luma_events (id, name, url, start_at, access, location, location_type, tags, visibility, require_approval)
     VALUES ${rows.join(", ")}`,
  );
}

/**
 * Registers Luma users on PauseCon's days: each of `guests` is a day, a
 * user's ID, and whether their place still waits for approval. A user the
 * database doesn't have is added, with a made-up name and address.
 */
export function addPauseConGuests(database: string, guests: [day: PauseConDay, user: string, pending?: boolean][]) {
  const rows = guests.map(
    ([day, user, pending]) => `('${PAUSECON[day].id}', '${user}', '${pending ? "pending_approval" : "approved"}')`,
  );
  runSql(
    database,
    `WITH g (event, usr, status) AS (VALUES ${rows.join(", ")}),
     people AS (
       INSERT INTO luma_people (user_id, email, name)
       SELECT DISTINCT usr, usr || '@example.com', 'Guest ' || usr FROM g ON CONFLICT (user_id) DO NOTHING
     )
     INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at)
     SELECT 'gst-' || event || '-' || usr, event, usr, status, '2027-01-04T10:00:00Z' FROM g`,
  );
}

/** PauseCon London 2027 itself, made by `by`, who watches it, with all five events and the nights around them. */
export function addPauseCon(database: string, by: string) {
  runSql(
    database,
    `WITH made AS (
       INSERT INTO conferences (slug, name, nights, created_by)
       VALUES ('pausecon-london-2027', 'PauseCon London 2027','{2027-02-26,2027-02-27,2027-02-28,2027-03-01,2027-03-02}', '${by}')
       RETURNING id
     ), watching AS (
       INSERT INTO watchers (conference_id, email, why) SELECT id, '${by}', 'created' FROM made
     )
     INSERT INTO conference_events (conference_id, luma_event_id)
     SELECT made.id, e.id FROM made, luma_events e WHERE e.id LIKE 'evt-pausecon-%'`,
  );
}
