// A made-up conference's events, for the flows about conferences: the days
// of a PauseCon, as the Luma import would have copied them from our calendar,
// their guests, and people signing up by its form.
import { expect, type Page } from "@playwright/test";
import type { PauseConDay as FormDay } from "@/lib/conferences/pausecon-london-2027";
import { runSql } from "@/scripts/fresh-database.mjs";
import { BASE } from "./fixtures";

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

/** The Luma user addPauseConPlace makes for someone's `email`. */
export const lumaUserOf = (email: string) => `usr-${email.split("@")[0].replaceAll(/[^a-z0-9]/g, "-")}`;

/**
 * Someone's place at PauseCon's `day` as Luma holds it, waiting for
 * approval or going, under their address `email`, since `at`: a Luma user of the
 * address, linked to the supporter the site made of their sign-up, if they
 * signed up by the form, as the import would link them; else to nobody yet,
 * as for someone who registered on Luma alone since the last import.
 */
export function addPauseConPlace(
  database: string,
  day: PauseConDay,
  person: { name: string; email: string },
  pending: boolean,
  at: string,
) {
  const { name, email } = person;
  const user = lumaUserOf(email);
  runSql(
    database,
    `WITH person AS (
       INSERT INTO luma_people (user_id, email, name) VALUES ('${user}', '${email}', '${name}')
       ON CONFLICT (user_id) DO NOTHING
     ), place AS (
       INSERT INTO luma_guests (id, event_id, user_id, approval_status, registered_at)
       VALUES ('gst-${day}-${user}', '${PAUSECON[day].id}', '${user}', '${pending ? "pending_approval" : "approved"}', '${at}')
     )
     INSERT INTO supporter_links (supporter_id, luma_user_id, matched_by, matched_value)
     SELECT DISTINCT k.supporter_id, '${user}', 'email', lower('${email}')
     FROM form_entries f JOIN supporter_links k ON k.form_entry_id = f.id
     WHERE lower(f.email) = lower('${email}')
       AND NOT EXISTS (SELECT 1 FROM supporter_links u WHERE u.luma_user_id = '${user}')`,
  );
}

/** Someone signing up for PauseCon by its form: the days they choose, whether they need a bed, and their number. */
export type PauseConSignup = {
  name: string;
  email: string;
  days: FormDay[];
  bed: boolean;
  /** For someone who chooses the lobby. */
  address?: string;
  /** Their mobile, one of their own, as two sign-ups with one number are linked to one supporter. */
  phone?: string;
};

/** Signs `person` up as the form does, without a page: what the form posts, to the route it posts to. */
export async function signUpByForm(page: Page, person: PauseConSignup) {
  const res = await page.request.post(`${BASE}/api/pausecon-london-2027/sign-up`, {
    data: {
      turnstileToken: "fixture-token",
      days: person.days,
      bed: person.bed ? "yes" : "no",
      name: person.name,
      email: person.email,
      phone: person.phone ?? "07700 900123",
      uk: "yes",
      postcode: "SW1A 1AA",
      address: person.address ?? "",
      conduct: true,
      adult: "yes",
      involved: "I've flyered with the London group since the summer.",
      concerned: "Nobody knows how to control what the labs are racing to build.",
      why: "To meet the others, and to learn to lobby my MP.",
      march: true,
    },
  });
  expect(await res.json()).toMatchObject({ ok: true });
}
