import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { cache } from "react";
import { query } from "@/lib/server/db.server";
import type { EventChoices } from "./list-filters";
import type { EventVisibility, LocationVisibility } from "@/lib/server/outside-services/luma-calendar.server";

// Our events on Luma, as the Luma import has them (luma-import.server.ts), for
// the staff interface's events pages, with who on staff owns each
// (event_owners), the link to its Google Doc (event_docs), and its hosts on
// Luma (luma_event_hosts); and what
// the events list's filters offer. The events page puts them together with
// the list's filters (./list-page.server.ts). Only our
// own: one another calendar runs and ours lists isn't ours to own. Setting
// an owner or a doc is ./staff-events.server.ts.

/** One of an event's hosts: their name on Luma, empty if Luma has none, and their supporter, once linked. */
export type EventHost = { name: string; supporterId: number | null };

export type StaffEvent = {
  id: string;
  name: string;
  /** Its page on luma.com. */
  url: string;
  /** When it starts. */
  startAt: Date;
  /** Its own time zone, as Luma names it (America/Los_Angeles), which its times are shown in; null until the import reads it. */
  timeZone: string | null;
  /** The venue's name, as Luma gives it: none for one online, or one whose location Luma doesn't have. */
  venue: string | null;
  /** None for one online, or one in person whose address Luma doesn't have. */
  city: string | null;
  /** How Luma says it's held: "offline", "zoom", "meet", "unknown" and the like; none if never read. */
  locationType: string | null;
  /** The calendar's tags on it in Luma: a local group, Big events, Online. */
  tags: string[];
  /** Whether one of its tags is the organisation's for events held online (EventSettings in lib/organisations.ts). */
  taggedOnline: boolean;
  /**
   * Whether the organisation's calendar tags its events: any of its events
   * has a tag. One that doesn't needs none on each (lib/events/tagging.server.ts).
   */
  calendarTagged: boolean;
  /** Gone from our Luma calendar, kept for its history. */
  removed: boolean;
  /** Who can see it on Luma. */
  visibility: EventVisibility;
  /** Whether its hosts approve each guest. */
  requireApproval: boolean;
  /** Who Luma shows where it is to: everyone, or only those registered. */
  locationVisibility: LocationVisibility;
  /** Whether it asks those who register questions of its own, as far as the import has read. */
  customQuestions: boolean;
  /** Registered and approved, and still on its guest list. */
  going: number;
  /** Its owner's staff email, if it has one. */
  owner: string | null;
  /** The link to its Google Doc, if anyone has set one. */
  doc: string | null;
  /** Its hosts on Luma, by name. */
  hosts: EventHost[];
};

/** An event as the list searches it: with its hosts' emails too, which the page never shows. */
export type SearchedEvent = StaffEvent & { hostEmails: string[] };

/**
 * Our events with who's going and their hosts, each counted or gathered
 * once for every event and joined, rather than once per event, which
 * Postgres prices far higher, over CI's limit, while a table's statistics
 * lag its rows (docs/code-structure.md, "How fast a query has to be").
 */
const SELECT_EVENTS = `SELECT e.id, e.name, 'https://luma.com/' || e.url AS url, e.start_at AS "startAt", e.time_zone AS "timeZone", e.location->>'address' AS venue, e.city, e.location_type AS "locationType", e.tags,
    coalesce($2 = ANY(e.tags), false) AS "taggedOnline",
    EXISTS (SELECT 1 FROM luma_events t WHERE t.tags <> '{}') AS "calendarTagged", e.removed_at IS NOT NULL AS removed, e.visibility, e.require_approval AS "requireApproval",
    e.location_visibility AS "locationVisibility", coalesce(cardinality(e.questions), 0) > 0 AS "customQuestions",
    coalesce(going.n, 0) AS going, o.owner, d.url AS doc, coalesce(hosts.list, '[]') AS hosts
  FROM luma_events e LEFT JOIN event_owners o ON o.event_id = e.id LEFT JOIN event_docs d ON d.event_id = e.id
    LEFT JOIN (SELECT g.event_id, count(*)::int AS n FROM luma_guests g
               WHERE g.approval_status = 'approved' AND g.removed_at IS NULL GROUP BY g.event_id) going
      ON going.event_id = e.id
    LEFT JOIN (SELECT h.event_id, json_agg(json_build_object('name', p.name, 'email', p.email, 'supporterId', k.supporter_id)
                 ORDER BY p.name = '', lower(p.name) COLLATE english, p.email) AS list
               FROM luma_event_hosts h JOIN luma_people p ON p.user_id = h.user_id
                 LEFT JOIN supporter_links k ON k.luma_user_id = h.user_id
               GROUP BY h.event_id) hosts
      ON hosts.event_id = e.id
  WHERE e.access = 'manage'`;

/**
 * Our events whose IDs are `ids`, or all of them, soonest first, each with
 * its hosts by name, those with none last, and their emails.
 */
export const listEvents = cache(async function listEvents(ids?: string[]): Promise<SearchedEvent[]> {
  const rows = await query<Omit<StaffEvent, "hosts"> & { hosts: (EventHost & { email: string })[] }>(
    `${SELECT_EVENTS} AND ($1::text[] IS NULL OR e.id = ANY($1)) ORDER BY e.start_at, e.id`,
    [ids ?? null, (await currentOrganisation()).events.onlineTag],
  );
  return rows.map((event) => ({
    ...event,
    hosts: event.hosts.map(({ name, supporterId }) => ({ name, supporterId })),
    hostEmails: event.hosts.map((host) => host.email),
  }));
});

/** An event as a page has it: without its hosts' emails. */
export function withoutEmails({ hostEmails, ...event }: SearchedEvent): StaffEvent {
  void hostEmails;
  return event;
}

/** The email of everyone on the organisation's staff, in order: whom an event can be given to. */
export const staffEmails = cache(async function staffEmails(): Promise<string[]> {
  const staff = await query<{ email: string }>("SELECT email FROM staff_permissions ORDER BY email");
  return staff.map((account) => account.email);
});

/** What the events list's filters offer, among `events`: every staff account, and every tag they have. */
export const choicesOf = cache(async function choicesOf(events: SearchedEvent[]): Promise<EventChoices> {
  return {
    staff: await staffEmails(),
    tags: [...new Set(events.flatMap((event) => event.tags))].sort((a, b) => a.localeCompare(b)),
  };
});

/** What the events list's filters offer: every staff account, and every tag our events have. */
export async function eventChoices(): Promise<EventChoices> {
  return choicesOf(await listEvents());
}
