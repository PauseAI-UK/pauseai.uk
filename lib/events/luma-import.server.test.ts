import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { wholeLumaEvent, wholeLumaGuest } from "@/lib/server/fixtures/luma-shapes";
import { WITHOUT_EVENTS } from "@/tests/organisations";
import { http, HttpResponse } from "msw";
import { query } from "@/lib/server/db.server";
import { inOrganisation } from "@/lib/server/organisation.server";
import { allResults, heldAtOnce } from "@/tests/at-once";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { server } from "@/tests/fixtures/msw";
import { startRunning } from "@/lib/server/import-runs.server";
import type { KeptError } from "@/lib/server/problems.server";
import { runJob } from "@/lib/jobs/jobs.server";
import { ANOTHER_RUNNING } from "@/lib/jobs/job-run.server";
import { importLuma } from "./luma-import.server";
import { eventProblems } from "./sent-copy";
import { outsideId } from "@/lib/problems";
import { supporterProblems } from "@/lib/supporters/problems-copy";
import { GUEST_STATUSES } from "./guests";

const API = "https://public-api.luma.com/v1";

/** An ISO time `n` days from now. */
const days = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

type Guest = Record<string, unknown>;

/** A small Luma: its lists, how it pages them, and what it refuses. Every request is noted. */
type FakeLuma = {
  events: Record<string, unknown>[];
  guests: Record<string, Guest[]>;
  /** Guests in no list, as when their status changes between two statuses' lists, found only when asked for alone. */
  unlisted: Record<string, Guest[]>;
  /** How many more times asking for a guest alone is answered before it answers 429; no end if not set. */
  lookupsLeft?: number;
  /** The requests left in Luma's minute, as a lookup's answer says; none said if not set. */
  lookupRemaining?: number;
  /** Each event's hosts, as its details list them. */
  hosts: Record<string, unknown[]>;
  /** Each event's questions, as its details list them; none for one not named. */
  questions: Record<string, unknown[]>;
  contacts: Record<string, unknown>[];
  pageSize: number;
  remaining?: number;
  /** Events whose guest list answers 500. */
  failGuests: string[];
  /** Events whose guest list answers 429. */
  rateLimitGuests: string[];
  /** Events deleted on Luma: their guest list and details answer 404. */
  deleted: string[];
  /** Events whose details answer 500, and 429. */
  failHosts: string[];
  rateLimitHosts: string[];
  failEvents: boolean;
  /** A contacts cursor that answers 500. */
  failContactsCursor?: string;
  /**
   * "events", "guests:evt-1" (one status's list), "guest:evt-1:gst-1" (one guest),
   * "hosts:evt-1" or "contacts", with the cursor if any.
   */
  requests: string[];
  /** Each guest the site asked Luma to register, as "evt-1:jane.smith@example.com". */
  added: string[];
  /** Whether registering guests answers 500. */
  failAdd: boolean;
  /** Guest lists being answered now, each held a moment, and the most at one time. */
  listsOpen: number;
  listsAtOnce: number;
};

function page(fake: FakeLuma, list: unknown[], cursor: string | null) {
  const from = Number(cursor ?? 0);
  const entries = list.slice(from, from + fake.pageSize);
  const more = from + fake.pageSize < list.length;
  const headers: Record<string, string> =
    fake.remaining === undefined ? {} : { "x-ratelimit-remaining": String(fake.remaining) };
  return HttpResponse.json(
    { entries, has_more: more, next_cursor: more ? String(from + fake.pageSize) : undefined },
    { headers },
  );
}

/** The requests for each status's list of an event's guests, one page each. */
const guestLists = (id: string) => GUEST_STATUSES.map(() => `guests:${id}`);

/** Luma's answer for an event it no longer has. */
const notFound = () =>
  HttpResponse.json({ message: "Sorry, we could not find what you were looking for.", code: null }, { status: 404 });

function fakeLuma(fake: Partial<FakeLuma> = {}): FakeLuma {
  const luma: FakeLuma = {
    events: [],
    guests: {},
    unlisted: {},
    hosts: {},
    questions: {},
    contacts: [],
    pageSize: 50,
    failGuests: [],
    rateLimitGuests: [],
    deleted: [],
    failHosts: [],
    rateLimitHosts: [],
    failEvents: false,
    requests: [],
    added: [],
    failAdd: false,
    listsOpen: 0,
    listsAtOnce: 0,
    ...fake,
  };
  const note = (what: string, cursor: string | null) => luma.requests.push(cursor ? `${what}@${cursor}` : what);
  server.use(
    http.get(`${API}/calendars/events/list`, ({ request }) => {
      const cursor = new URL(request.url).searchParams.get("pagination_cursor");
      note("events", cursor);
      if (luma.failEvents) return new HttpResponse(null, { status: 500 });
      return page(luma, luma.events, cursor);
    }),
    http.get(`${API}/events/guests/list`, async ({ request }) => {
      const params = new URL(request.url).searchParams;
      const id = params.get("event_id")!;
      const status = params.get("approval_status");
      const cursor = params.get("pagination_cursor");
      // By its event alone, as an event's lists are asked for at once, in no set order.
      note(`guests:${id}`, cursor);
      luma.listsAtOnce = Math.max(luma.listsAtOnce, ++luma.listsOpen);
      await new Promise((resolve) => setTimeout(resolve, 5));
      luma.listsOpen--;
      if (luma.deleted.includes(id)) return notFound();
      if (luma.failGuests.includes(id)) return new HttpResponse(null, { status: 500 });
      if (luma.rateLimitGuests.includes(id)) return new HttpResponse(null, { status: 429 });
      const guests = (luma.guests[id] ?? []).filter((g) => !status || g.approval_status === status);
      return page(luma, guests, cursor);
    }),
    http.get(`${API}/events/guests/get`, ({ request }) => {
      const params = new URL(request.url).searchParams;
      const [id, guestId] = [params.get("event_id")!, params.get("id")!];
      note(`guest:${id}:${guestId}`, null);
      if (luma.lookupsLeft !== undefined && luma.lookupsLeft-- <= 0) return new HttpResponse(null, { status: 429 });
      const found = [...(luma.guests[id] ?? []), ...(luma.unlisted[id] ?? [])].find((g) => g.id === guestId);
      // Luma's requests left, on a 404 as on any answer.
      const headers: Record<string, string> =
        luma.lookupRemaining === undefined ? {} : { "x-ratelimit-remaining": String(luma.lookupRemaining) };
      return found
        ? HttpResponse.json(found, { headers })
        : HttpResponse.json({ message: "Sorry, we could not find that guest.", code: null }, { status: 404, headers });
    }),
    http.get(`${API}/events/get`, ({ request }) => {
      const id = new URL(request.url).searchParams.get("event_id")!;
      note(`hosts:${id}`, null);
      if (luma.deleted.includes(id)) return notFound();
      if (luma.failHosts.includes(id)) return new HttpResponse(null, { status: 500 });
      if (luma.rateLimitHosts.includes(id)) return new HttpResponse(null, { status: 429 });
      const headers: Record<string, string> =
        luma.remaining === undefined ? {} : { "x-ratelimit-remaining": String(luma.remaining) };
      return HttpResponse.json(
        { require_approval: false, hosts: luma.hosts[id] ?? [], registration_questions: luma.questions[id] },
        { headers },
      );
    }),
    http.post(`${API}/events/guests/add`, async ({ request }) => {
      const body = (await request.json()) as { event_id: string; guests: { email: string }[] };
      note(`add:${body.event_id}`, null);
      luma.added.push(...body.guests.map((g) => `${body.event_id}:${g.email}`));
      if (luma.failAdd) return new HttpResponse(null, { status: 500 });
      return HttpResponse.json({ skipped: [] });
    }),
    http.get(`${API}/calendars/contacts/list`, ({ request }) => {
      const cursor = new URL(request.url).searchParams.get("pagination_cursor");
      note("contacts", cursor);
      if (cursor && cursor === luma.failContactsCursor) return new HttpResponse(null, { status: 500 });
      return page(luma, luma.contacts, cursor);
    }),
  );
  return luma;
}

const event = (id: string, startAt: string, more: Record<string, unknown> = {}) =>
  wholeLumaEvent({
    id,
    url: `https://luma.com/${id}`,
    name: `Event ${id}`,
    start_at: startAt,
    visibility: "public",
    access: "manage",
    geo_address_json: { city: "London", address: "Somewhere" },
    coordinate: { latitude: 51.5, longitude: -0.1 },
    ...more,
  });

const guest = (n: number, more: Guest = {}): Guest => ({
  ...wholeLumaGuest({}),
  id: `gst-${n}`,
  user_id: `usr-${n}`,
  user_email: `Person${n}@Example.com`,
  user_name: `Person ${n}`,
  approval_status: "approved",
  registered_at: "2026-10-01T10:00:00.000Z",
  ...more,
});

const contact = (n: number, createdAt = "2026-09-01T00:00:00.000Z") => ({
  user_id: `usr-${n}`,
  email: `person${n}@example.com`,
  name: `Person ${n}`,
  created_at: createdAt,
});

const optOuts = () =>
  query<{ address: string; source: string; resubscribed_at: Date | null }>(
    "SELECT address, source, resubscribed_at FROM opt_outs ORDER BY id",
  );
const runs = () =>
  query<{ status: string; error: string | null; result: Record<string, unknown> }>(
    "SELECT status, failure->>'said' AS error, result FROM import_runs ORDER BY id",
  );
const guestRows = () =>
  query<{ id: string; event_id: string; user_id: string; removed_at: Date | null; postcode: string | null }>(
    "SELECT id, event_id, user_id, removed_at, postcode FROM luma_guests ORDER BY id",
  );
const eventRows = () =>
  query<{ id: string; guests_synced_at: Date | null; guests_failure: KeptError | null }>(
    "SELECT id, guests_synced_at, guests_failure FROM luma_events ORDER BY id",
  );
const setSynced = (id: string, interval: string | null) =>
  query(
    `UPDATE luma_events SET guests_synced_at = CASE WHEN $2::text IS NULL THEN NULL ELSE now() - $2::interval END WHERE id = $1`,
    [id, interval],
  );

beforeEach(() => vi.stubEnv("LUMA_API_KEY", "k"));
afterEach(() => vi.unstubAllEnvs());

describeWithDatabase("importLuma", () => {
  useTestDatabase();

  it("keeps guests' numbers in international format, leaving out and reporting one it can't read", async () => {
    fakeLuma({
      events: [event("evt-live", days(1))],
      guests: {
        "evt-live": [guest(1, { phone_number: "07700 900001" }), guest(2, { phone_number: "0770?900002" })],
      },
      contacts: [],
    });
    await importLuma("jo@pauseai.uk");
    expect(await query("SELECT id, phone FROM luma_guests ORDER BY id")).toEqual([
      { id: "gst-1", phone: "+447700900001" },
      { id: "gst-2", phone: null },
    ]);
    expect(await query("SELECT problems FROM import_runs")).toEqual([
      { problems: [eventProblems.numbersUnread({ unread: 1, event: outsideId("evt-live") })] },
    ]);
  });

  it("keeps each event's location whole, as Luma gives it, its city and region from it, and who Luma shows it to", async () => {
    const oxfordBlue = {
      address: "The Oxford Blue",
      full_address: "The Oxford Blue, 32 Marston St, Oxford OX4 1JU, UK",
      city: "Oxford",
      region: "England",
      country: "United Kingdom",
      google_maps_place_id: "place-1",
    };
    const [soon, later] = [days(1), days(2)];
    const located = (location: object | null, visibility?: string) => [
      event("evt-oxford", soon, { geo_address_json: location, location_visibility: visibility }),
      event("evt-online", later, { geo_address_json: null, coordinate: null }),
    ];
    fakeLuma({ events: located(oxfordBlue, "guests-only"), guests: {}, contacts: [] });
    await importLuma("jo@pauseai.uk");
    const rows = () => query("SELECT id, location, city, region, location_visibility FROM luma_events ORDER BY id");
    expect(await rows()).toEqual([
      { id: "evt-online", location: null, city: null, region: null, location_visibility: "public" },
      { id: "evt-oxford", location: oxfordBlue, city: "Oxford", region: "England", location_visibility: "guests-only" },
    ]);

    // A new address, shown to everyone, is a change the next run copies.
    const moved = { ...oxfordBlue, address: "Quakers", city: "Guildford" };
    fakeLuma({ events: located(moved, "public"), guests: {}, contacts: [] });
    expect((await importLuma("jo@pauseai.uk")).events).toBe(1);
    expect((await rows())[1]).toMatchObject({ location: moved, city: "Guildford", location_visibility: "public" });
  });

  it("keeps an event on another site, which Luma says little of, as private and of no known kind of place", async () => {
    fakeLuma({ events: [event("evt-elsewhere", days(1), { platform: "external" })], guests: {}, contacts: [] });
    await importLuma("jo@pauseai.uk");
    expect(await query("SELECT id, visibility, location_type FROM luma_events")).toEqual([
      { id: "evt-elsewhere", visibility: "private", location_type: null },
    ]);
  });

  it("keeps each event's own time zone, as Luma names it, and a new one as a change", async () => {
    const zoned = (timezone: string) => [event("evt-teach-in", days(1), { timezone })];
    fakeLuma({ events: zoned("Europe/London"), guests: {}, contacts: [] });
    await importLuma("jo@pauseai.uk");
    const zone = async () =>
      (await query<{ time_zone: string | null }>("SELECT time_zone FROM luma_events"))[0].time_zone;
    expect(await zone()).toBe("Europe/London");
    fakeLuma({ events: zoned("America/New_York"), guests: {}, contacts: [] });
    expect((await importLuma("jo@pauseai.uk")).events).toBe(1);
    expect(await zone()).toBe("America/New_York");
  });

  it("copies the events, their registered guests and the contacts, once", async () => {
    const jane = guest(1, {
      phone_number: "+447700900001",
      registration_answers: [
        { label: "Your postcode", value: "M1 1AE" },
        { label: "First line of your address", value: "1 Example Street" },
      ],
      utm_source: "flyer",
    });
    const luma = fakeLuma({
      events: [event("evt-live", days(1)), event("evt-old", days(-60), { geo_address_json: null, coordinate: null })],
      guests: {
        "evt-live": [
          jane,
          guest(2, { approval_status: "waitlist" }),
          guest(3, { approval_status: "invited", registered_at: null }),
          guest(4, { approval_status: "session" }),
          // Luma never lists a guest twice; if it did, the row would be written once.
          jane,
        ],
        "evt-old": [guest(1, { id: "gst-6" }), guest(5, { approval_status: "declined" })],
      },
      contacts: [contact(1), contact(6)],
    });

    const result = await importLuma("jo@pauseai.uk");
    expect(result).toEqual({
      events: 2,
      eventsSynced: 2,
      eventsLeft: 0,
      guestsChanged: 4,
      hostsChanged: 0,
      people: 3,
      contacts: 2,
      contactPages: 1,
      eventsTagged: 0,
      supportersAdded: 4,
      linked: 4,
      places: { postcodes: 1, towns: 1, failed: false },
      requests: 12,
      refreshed: true,
    });
    expect(await query("SELECT count(*)::int AS n FROM supporter_links")).toEqual([{ n: 4 }]);
    expect(luma.requests).toEqual([
      "events",
      ...guestLists("evt-live"),
      ...guestLists("evt-old"),
      "hosts:evt-live",
      "hosts:evt-old",
      "contacts",
    ]);
    expect(await query("SELECT id, name, city, latitude FROM luma_events ORDER BY id")).toEqual([
      { id: "evt-live", name: "Event evt-live", city: "London", latitude: 51.5 },
      { id: "evt-old", name: "Event evt-old", city: null, latitude: null },
    ]);
    expect(await query("SELECT user_id, email, name, contact_since FROM luma_people ORDER BY user_id")).toEqual([
      {
        user_id: "usr-1",
        email: "person1@example.com",
        name: "Person 1",
        contact_since: new Date(contact(1).created_at),
      },
      { user_id: "usr-2", email: "person2@example.com", name: "Person 2", contact_since: null },
      { user_id: "usr-5", email: "person5@example.com", name: "Person 5", contact_since: null },
      {
        user_id: "usr-6",
        email: "person6@example.com",
        name: "Person 6",
        contact_since: new Date(contact(1).created_at),
      },
    ]);
    expect(
      await query(
        `SELECT id, approval_status, phone, postcode, address_first_line AS address, utm_source FROM luma_guests ORDER BY id`,
      ),
    ).toEqual([
      {
        id: "gst-1",
        approval_status: "approved",
        phone: "+447700900001",
        postcode: "M1 1AE",
        address: "1 Example Street",
        utm_source: "flyer",
      },
      { id: "gst-2", approval_status: "waitlist", phone: null, postcode: null, address: null, utm_source: null },
      { id: "gst-5", approval_status: "declined", phone: null, postcode: null, address: null, utm_source: null },
      { id: "gst-6", approval_status: "approved", phone: null, postcode: null, address: null, utm_source: null },
    ]);
    expect((await eventRows()).map((e) => e.guests_synced_at !== null)).toEqual([true, true]);
    expect((await runs())[0]).toMatchObject({ status: "ok", result: { events: 2 } });

    // At once: neither event's guests nor hosts are due again, and nothing's new.
    const again = await importLuma("jo@pauseai.uk");
    expect(again).toEqual({
      events: 0,
      eventsSynced: 0,
      eventsLeft: 0,
      guestsChanged: 0,
      hostsChanged: 0,
      people: 0,
      contacts: 0,
      contactPages: 1,
      eventsTagged: 0,
      supportersAdded: 0,
      linked: 0,
      // Nothing new to look up.
      places: { postcodes: 0, towns: 0, failed: false },
      requests: 2,
    });
    expect((await runs())[1].status).toBe("unchanged");

    // An event edited in Luma: changed here, and its guests not read again for it.
    luma.events[0] = event("evt-live", days(1), { name: "Renamed" });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ events: 1, eventsSynced: 0, requests: 2 });
  });

  it("works out the supporters again after a change, and after an hour without, but not after a run that changed nothing within the hour", async () => {
    fakeLuma({ events: [event("evt-1", days(1))], guests: { "evt-1": [guest(1)] }, contacts: [contact(1)] });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ events: 1, refreshed: true });
    expect(await importLuma("jo@pauseai.uk")).not.toHaveProperty("refreshed");
    // The run that worked them out, over an hour ago.
    await query("UPDATE import_runs SET at = now() - interval '61 minutes' WHERE (result->>'refreshed')::boolean");
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ events: 0, refreshed: true });
    expect(await importLuma("jo@pauseai.uk")).not.toHaveProperty("refreshed");
  });

  it("stops at the first events page with nothing new, and once a day reads every page and marks events gone from the calendar removed", async () => {
    const luma = fakeLuma({
      events: [event("evt-3", days(3)), event("evt-2", days(2)), event("evt-1", days(1))],
      guests: { "evt-1": [guest(1)] },
      pageSize: 1,
    });
    await importLuma("jo@pauseai.uk");
    expect(luma.requests.filter((r) => r.startsWith("events"))).toEqual(["events", "events@1", "events@2"]);
    expect(await guestRows()).toHaveLength(1);

    // Not due a full pass, so the first unchanged page ends it.
    luma.requests.length = 0;
    luma.events[0] = event("evt-3", days(3), { name: "Renamed" });
    expect((await importLuma("jo@pauseai.uk")).events).toBe(1);
    expect(luma.requests.filter((r) => r.startsWith("events"))).toEqual(["events", "events@1"]);

    // Due one: every page, and the event no longer listed is marked removed, keeping its guests.
    const fullPassDue = () =>
      query("UPDATE luma_import_state SET full_pass_at = now() - interval '1 day' WHERE list = 'events'");
    const removed = () => query<{ id: string }>("SELECT id FROM luma_events WHERE removed_at IS NOT NULL");
    await fullPassDue();
    const gone = luma.events.pop()!;
    luma.requests.length = 0;
    expect((await importLuma("jo@pauseai.uk")).events).toBe(1);
    expect(luma.requests.filter((r) => r.startsWith("events"))).toEqual(["events", "events@1"]);
    expect(await removed()).toEqual([{ id: "evt-1" }]);
    expect(await guestRows()).toHaveLength(1);

    // Its guests aren't read while it's removed, however long since they were.
    await setSynced("evt-1", "100 days");
    luma.requests.length = 0;
    await importLuma("jo@pauseai.uk");
    expect(luma.requests.filter((r) => r.startsWith("guests:evt-1"))).toEqual([]);

    // A second full pass leaves it as it was; listed again, it's back.
    await fullPassDue();
    expect((await importLuma("jo@pauseai.uk")).events).toBe(0);
    luma.events.push(gone);
    await fullPassDue();
    expect((await importLuma("jo@pauseai.uk")).events).toBe(1);
    expect(await removed()).toEqual([]);
  });

  it("reads guests again when due, live events first, then never read, then settled, with failed ones last", async () => {
    const luma = fakeLuma({
      events: [
        event("evt-live", days(1)),
        event("evt-new", days(-10)),
        event("evt-settled-early", days(-10)),
        event("evt-settled-stale", days(-100)),
        event("evt-settled-fresh", days(-100)),
        event("evt-failed", days(2)),
        event("evt-view", days(1), { access: "view" }),
      ],
      failGuests: ["evt-failed"],
    });
    await importLuma("jo@pauseai.uk");
    expect((await eventRows()).find((e) => e.id === "evt-failed")).toMatchObject({
      guests_synced_at: null,
      guests_failure: {
        said: "Luma answered 500 for /v1/events/guests/list",
        service: "luma",
        kind: "server-error",
        status: 500,
      },
    });
    await setSynced("evt-live", "2 hours");
    await setSynced("evt-new", null);
    // Read a day after it started, so still settling.
    await query("UPDATE luma_events SET guests_synced_at = start_at + interval '1 day' WHERE id = 'evt-settled-early'");
    await setSynced("evt-settled-stale", "31 days");
    await setSynced("evt-settled-fresh", "10 days");
    luma.requests.length = 0;
    luma.failGuests = [];
    const result = await importLuma("jo@pauseai.uk");
    expect(luma.requests).toEqual([
      "events",
      ...guestLists("evt-live"),
      ...guestLists("evt-new"),
      ...guestLists("evt-settled-early"),
      ...guestLists("evt-settled-stale"),
      ...guestLists("evt-failed"),
      "contacts",
    ]);
    expect(result).toMatchObject({ eventsSynced: 5, eventsLeft: 0 });
    expect((await eventRows()).find((e) => e.id === "evt-failed")).toMatchObject({ guests_failure: null });
  });

  it("marks a guest gone from the list as removed, and back again when seen, and changes a person's details", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(1))], guests: { "evt-1": [guest(1), guest(2)] } });
    await importLuma("jo@pauseai.uk");
    luma.guests["evt-1"] = [guest(1, { user_name: "Person One" })];
    await setSynced("evt-1", "2 hours");
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ guestsChanged: 1, people: 1 });
    expect((await guestRows()).map((g) => [g.id, g.removed_at !== null])).toEqual([
      ["gst-1", false],
      ["gst-2", true],
    ]);
    luma.guests["evt-1"] = [guest(1, { user_name: "Person One" }), guest(2)];
    await setSynced("evt-1", "2 hours");
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ guestsChanged: 1, people: 0 });
    expect((await guestRows()).map((g) => g.removed_at)).toEqual([null, null]);
  });

  it("keeps every registration, though Luma lists invitees among them, and declined invites with them", async () => {
    // Luma's whole list, by registration, puts invitees, who never registered, before older registrations.
    const invited = (n: number) => guest(n, { approval_status: "invited", registered_at: null });
    const luma = fakeLuma({
      events: [event("evt-1", days(1))],
      guests: {
        "evt-1": [
          guest(1),
          invited(10),
          invited(11),
          guest(2, { registered_at: "2026-09-01T10:00:00.000Z" }),
          guest(12, { approval_status: "declined", registered_at: null }),
        ],
      },
      pageSize: 2,
    });
    await importLuma("jo@pauseai.uk");
    expect((await guestRows()).map((g) => g.id)).toEqual(["gst-1", "gst-2"]);
    expect(luma.requests.filter((r) => r.startsWith("guests:"))).toEqual(guestLists("evt-1"));
    // The four lists asked for side by side, not one after another.
    expect(luma.listsAtOnce).toBe(4);
  });

  it("keeps a guest a host added as going, from when they were added, but not an invite turned down", async () => {
    const added = "2026-09-02T21:11:48.424Z";
    fakeLuma({
      events: [event("evt-1", days(1))],
      guests: {
        "evt-1": [
          // Added by a host: going, with no time of registering, only of being added.
          guest(1, { registered_at: null, invited_at: added }),
          guest(2, { approval_status: "waitlist", registered_at: null, invited_at: added }),
          // Going, with neither time: nothing to date them by.
          guest(3, { registered_at: null }),
          // An invite turned down, or one Luma declines once the event is over.
          guest(4, { approval_status: "declined", registered_at: null, invited_at: added }),
          guest(5, { invited_at: added }),
        ],
      },
    });
    await importLuma("jo@pauseai.uk");
    expect(await query("SELECT id, approval_status, registered_at FROM luma_guests ORDER BY id")).toEqual([
      { id: "gst-1", approval_status: "approved", registered_at: new Date(added) },
      { id: "gst-2", approval_status: "waitlist", registered_at: new Date(added) },
      // Registered, so dated by that, not by when they were invited.
      { id: "gst-5", approval_status: "approved", registered_at: new Date(guest(5).registered_at as string) },
    ]);
  });

  it("asks about a guest no list had before marking them removed, keeping one whose status changed between lists", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(1))], guests: { "evt-1": [guest(1), guest(2), guest(3)] } });
    await importLuma("jo@pauseai.uk");
    // gst-2 is declined between the declined list and the approved one, so in neither; gst-3 is gone from Luma.
    luma.guests["evt-1"] = [guest(1)];
    luma.unlisted["evt-1"] = [guest(2, { approval_status: "declined" })];
    await setSynced("evt-1", "2 hours");
    luma.requests.length = 0;
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ guestsChanged: 2 });
    expect(luma.requests.filter((r) => r.startsWith("guest:"))).toEqual(["guest:evt-1:gst-2", "guest:evt-1:gst-3"]);
    expect(
      await query("SELECT id, approval_status, removed_at IS NOT NULL AS removed FROM luma_guests ORDER BY id"),
    ).toEqual([
      { id: "gst-1", approval_status: "approved", removed: false },
      { id: "gst-2", approval_status: "declined", removed: false },
      { id: "gst-3", approval_status: "approved", removed: true },
    ]);
  });

  it("stops asking about guests alone once Luma says its minute is nearly used, by its answer for a guest it doesn't have", async () => {
    const luma = fakeLuma({
      events: [event("evt-1", days(1))],
      guests: { "evt-1": [1, 2, 3, 4].map((n) => guest(n)) },
    });
    await importLuma("jo@pauseai.uk");
    // Three gone from Luma; its 404 for the first says 49 requests are left, under what the run leaves the site.
    luma.guests["evt-1"] = [guest(1)];
    luma.lookupRemaining = 49;
    await setSynced("evt-1", "2 hours");
    luma.requests.length = 0;
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ guestsChanged: 1, stoppedBy: "rate-limit" });
    expect(luma.requests.filter((r) => r.startsWith("guest:"))).toEqual(["guest:evt-1:gst-2"]);
    expect((await guestRows()).filter((g) => g.removed_at !== null).map((g) => g.id)).toEqual(["gst-2"]);
  });

  it("keeps each answer about a guest no list had when Luma's limit stops the run, and finishes the event on the next", async () => {
    const luma = fakeLuma({
      events: [event("evt-1", days(1))],
      guests: { "evt-1": [1, 2, 3, 4, 5].map((n) => guest(n)) },
    });
    await importLuma("jo@pauseai.uk");
    // Four in no list: gst-2 gone from Luma, gst-3 back to invited, gst-4 and gst-5 gone. Luma answers two lookups.
    luma.guests["evt-1"] = [guest(1)];
    luma.unlisted["evt-1"] = [guest(3, { approval_status: "invited", registered_at: null })];
    luma.lookupsLeft = 2;
    await setSynced("evt-1", "2 hours");
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ guestsChanged: 2, stoppedBy: "rate-limit" });
    const removed = async () => (await guestRows()).filter((g) => g.removed_at !== null).map((g) => g.id);
    const readJustNow = async () =>
      (
        await query<{ read: boolean }>("SELECT guests_synced_at > now() - interval '1 minute' AS read FROM luma_events")
      )[0].read;
    expect(await removed()).toEqual(["gst-2", "gst-3"]);
    expect(await readJustNow()).toBe(false);

    // The next run asks only about those left, and finishes the event.
    luma.lookupsLeft = undefined;
    luma.requests.length = 0;
    await setSynced("evt-1", "2 hours");
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ guestsChanged: 2 });
    expect(luma.requests.filter((r) => r.startsWith("guest:"))).toEqual(["guest:evt-1:gst-4", "guest:evt-1:gst-5"]);
    expect(await removed()).toEqual(["gst-2", "gst-3", "gst-4", "gst-5"]);
    expect(await readJustNow()).toBe(true);
  });

  it("never brings back an erased user, as a guest or a contact", async () => {
    await addRow("luma_erased", { user_id: "usr-1" });
    fakeLuma({ events: [event("evt-1", days(1))], guests: { "evt-1": [guest(1), guest(2)] }, contacts: [contact(1)] });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ guestsChanged: 1, people: 1, contacts: 0 });
    expect((await query("SELECT user_id FROM luma_people")).map((p) => p.user_id)).toEqual(["usr-2"]);
  });

  it("reads our events' hosts and questions when due: either never read, or still to come and not read in the last hour; still to come first, then never read, newest first, failed last", async () => {
    const luma = fakeLuma({
      events: [
        event("evt-soon", days(1)),
        event("evt-later", days(5)),
        event("evt-recent", days(3)),
        event("evt-past-read", days(-30)),
        event("evt-past-new", days(-20)),
        event("evt-past-old", days(-90)),
        event("evt-past-unasked", days(-40)),
        event("evt-gone", days(4)),
        event("evt-failed", days(2)),
        event("evt-view", days(1), { access: "view" }),
      ],
      failHosts: ["evt-failed"],
    });
    await importLuma("jo@pauseai.uk");
    expect(await query("SELECT hosts_failure FROM luma_events WHERE id = 'evt-failed'")).toEqual([
      {
        hosts_failure: {
          said: "Luma answered 500 for /v1/events/get",
          service: "luma",
          kind: "server-error",
          status: 500,
        },
      },
    ]);
    const hostsRead = (interval: string | null, ids: string[]) =>
      query(
        `UPDATE luma_events SET hosts_synced_at = CASE WHEN $1::text IS NULL THEN NULL ELSE now() - $1::interval END
         WHERE id = ANY($2)`,
        [interval, ids],
      );
    await hostsRead("2 hours", ["evt-soon", "evt-later", "evt-past-read", "evt-past-unasked", "evt-gone"]);
    // Over, its hosts read, and its questions never.
    await query("UPDATE luma_events SET questions = NULL WHERE id = 'evt-past-unasked'");
    await hostsRead("30 minutes", ["evt-recent"]);
    await hostsRead(null, ["evt-past-new", "evt-past-old"]);
    // Taken off the calendar.
    luma.events = luma.events.filter((e) => e.id !== "evt-gone");
    await query("UPDATE luma_events SET removed_at = now() WHERE id = 'evt-gone'");
    luma.requests.length = 0;
    luma.failHosts = [];
    await importLuma("jo@pauseai.uk");
    expect(luma.requests.filter((r) => r.startsWith("hosts:"))).toEqual([
      "hosts:evt-later",
      "hosts:evt-soon",
      "hosts:evt-past-new",
      "hosts:evt-past-old",
      "hosts:evt-past-unasked",
      "hosts:evt-failed",
    ]);
    // Every one of ours has its questions now; the one another calendar runs never will.
    expect(await query("SELECT id FROM luma_events WHERE questions IS NULL")).toEqual([{ id: "evt-view" }]);
    expect(await query("SELECT hosts_failure FROM luma_events WHERE id = 'evt-failed'")).toEqual([
      { hosts_failure: null },
    ]);
  });

  it("marks an event deleted on Luma as removed when its guests or hosts answer 404, before a full pass would, with no problem", async () => {
    const luma = fakeLuma({
      events: [event("evt-guests", days(5)), event("evt-hosts", days(-100)), event("evt-kept", days(4))],
      guests: { "evt-guests": [guest(1)] },
    });
    await importLuma("jo@pauseai.uk");
    // Deleted on Luma, though still on the list a quick run reads, which stops at its first unchanged page.
    // One is due its guests; the other, long over, only its hosts.
    luma.deleted = ["evt-guests", "evt-hosts"];
    await setSynced("evt-guests", "2 hours");
    await query("UPDATE luma_events SET hosts_synced_at = NULL WHERE id = 'evt-hosts'");
    luma.requests.length = 0;
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ events: 2 });
    expect(luma.requests.filter((r) => r.includes(":evt-guests"))).toEqual(guestLists("evt-guests"));
    expect(luma.requests.filter((r) => r.endsWith(":evt-hosts"))).toEqual(["hosts:evt-hosts"]);
    expect(
      await query(
        "SELECT id, removed_at IS NOT NULL AS removed, guests_failure, hosts_failure FROM luma_events ORDER BY id",
      ),
    ).toEqual([
      { id: "evt-guests", removed: true, guests_failure: null, hosts_failure: null },
      { id: "evt-hosts", removed: true, guests_failure: null, hosts_failure: null },
      { id: "evt-kept", removed: false, guests_failure: null, hosts_failure: null },
    ]);
    // Its guests are kept, as a full pass keeps a removed event's.
    expect((await guestRows()).map((g) => [g.id, g.removed_at])).toEqual([["gst-1", null]]);
    const [latest] = await query<{ problems: unknown }>("SELECT problems FROM import_runs ORDER BY id DESC LIMIT 1");
    expect(latest.problems).toEqual([]);
  });

  it("adds an event's hosts as people, dated from the second read on, takes off those no longer listed, and never brings back an erased one", async () => {
    await addRow("luma_erased", { user_id: "usr-9" });
    const host = (n: number, name: string | null = `Person ${n}`) => ({
      id: `usr-${n}`,
      email: ` Person${n}@Example.com `,
      name,
    });
    const luma = fakeLuma({
      events: [event("evt-1", days(1))],
      guests: { "evt-1": [guest(1)] },
      hosts: { "evt-1": [host(1), host(2, null), host(9), host(2, null)] },
    });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ hostsChanged: 2, people: 2 });
    const hosts = () =>
      query("SELECT event_id, user_id, added_at IS NOT NULL AS dated FROM luma_event_hosts ORDER BY user_id");
    // The first read's hosts may have been there since the event was made: no date of their own.
    expect(await hosts()).toEqual([
      { event_id: "evt-1", user_id: "usr-1", dated: false },
      { event_id: "evt-1", user_id: "usr-2", dated: false },
    ]);
    expect(await query("SELECT user_id, email, name FROM luma_people ORDER BY user_id")).toEqual([
      { user_id: "usr-1", email: "person1@example.com", name: "Person 1" },
      { user_id: "usr-2", email: "person2@example.com", name: "" },
    ]);
    expect(await query("SELECT hosts_synced_at IS NOT NULL AS read FROM luma_events")).toEqual([{ read: true }]);

    // Two hours on: one host gone, another named, and one new.
    luma.hosts["evt-1"] = [host(2), host(3)];
    await query("UPDATE luma_events SET hosts_synced_at = now() - interval '2 hours'");
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ hostsChanged: 2, people: 2 });
    // The new one is dated by this read; the one kept keeps none.
    expect(await hosts()).toEqual([
      { event_id: "evt-1", user_id: "usr-2", dated: false },
      { event_id: "evt-1", user_id: "usr-3", dated: true },
    ]);

    // The same again changes nothing.
    await query("UPDATE luma_events SET hosts_synced_at = now() - interval '2 hours'");
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ hostsChanged: 0, people: 0 });
  });

  it("keeps the questions each event asks, as Luma labels them, as they are at each read of its hosts", async () => {
    const luma = fakeLuma({
      events: [event("evt-1", days(1)), event("evt-2", days(2))],
      questions: {
        "evt-1": [
          { id: "q-1", label: "What's your postcode?" },
          { id: "q-2", label: "First line of your address" },
        ],
      },
    });
    const questions = () => query("SELECT id, questions FROM luma_events ORDER BY id");
    expect(await questions()).toEqual([]);
    await importLuma("jo@pauseai.uk");
    // One that asks nothing has none, which isn't the same as never read.
    expect(await questions()).toEqual([
      { id: "evt-1", questions: ["What's your postcode?", "First line of your address"] },
      { id: "evt-2", questions: [] },
    ]);

    // Two hours on, one question reworded and one gone; a read that fails keeps what the last one found.
    luma.questions["evt-1"] = [{ id: "q-1", label: "Postcode" }];
    luma.questions["evt-2"] = [{ id: "q-3", label: "Never read" }];
    luma.failHosts = ["evt-2"];
    await query("UPDATE luma_events SET hosts_synced_at = now() - interval '2 hours'");
    await importLuma("jo@pauseai.uk");
    expect(await questions()).toEqual([
      { id: "evt-1", questions: ["Postcode"] },
      { id: "evt-2", questions: [] },
    ]);
  });

  it("stops reading hosts when Luma's rate limit is reached, leaving the rest for the next run", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(1)), event("evt-2", days(2))], rateLimitHosts: ["evt-2"] });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ hostsChanged: 0, stoppedBy: "rate-limit" });
    expect(luma.requests.filter((r) => r.startsWith("hosts:"))).toEqual(["hosts:evt-2"]);
    expect(await query("SELECT count(*)::int AS n FROM luma_events WHERE hosts_synced_at IS NULL")).toEqual([{ n: 2 }]);
  });

  it("copies when each event was made on Luma, and counts a change to it as a change to the event", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(1))] });
    await importLuma("jo@pauseai.uk");
    expect(await query("SELECT created_at FROM luma_events")).toEqual([
      { created_at: new Date("2026-01-01T00:00:00.000Z") },
    ]);
    luma.events[0] = event("evt-1", days(1), { created_at: "2026-09-01T10:00:00.000Z" });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ events: 1 });
    expect(await query("SELECT created_at FROM luma_events")).toEqual([
      { created_at: new Date("2026-09-01T10:00:00.000Z") },
    ]);
  });

  it("keeps events that aren't public, past and to come, with who can see each and whether guests need approving, and counts a change to either", async () => {
    const luma = fakeLuma({
      events: [
        event("evt-public", days(3)),
        event("evt-private", days(2), { visibility: "private", require_approval: true }),
        event("evt-members", days(-30), { visibility: "members-only" }),
      ],
    });
    const stored = () =>
      query("SELECT id, visibility, require_approval FROM luma_events WHERE removed_at IS NULL ORDER BY start_at");
    await importLuma("jo@pauseai.uk");
    expect(await stored()).toEqual([
      { id: "evt-members", visibility: "members-only", require_approval: false },
      { id: "evt-private", visibility: "private", require_approval: true },
      { id: "evt-public", visibility: "public", require_approval: false },
    ]);

    luma.events[0] = event("evt-public", days(3), { visibility: "private" });
    luma.events[1] = event("evt-private", days(2), { visibility: "private" });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ events: 2 });
    expect(await stored()).toEqual([
      { id: "evt-members", visibility: "members-only", require_approval: false },
      { id: "evt-private", visibility: "private", require_approval: false },
      { id: "evt-public", visibility: "private", require_approval: false },
    ]);
  });

  it("stops choosing work when Luma's rate limit is near, or reached, or its time is up, and says so", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(1)), event("evt-2", days(2))], remaining: 10 });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({
      events: 2,
      eventsSynced: 0,
      eventsLeft: 2,
      requests: 1,
      stoppedBy: "rate-limit",
    });
    expect((await runs()).at(-1)).toMatchObject({ status: "ok", result: { stoppedBy: "rate-limit" } });

    luma.remaining = undefined;
    luma.rateLimitGuests = ["evt-2"];
    // The events, then the event's four guest lists, asked for at once, each answering 429.
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({
      eventsSynced: 0,
      eventsLeft: 2,
      requests: 5,
      stoppedBy: "rate-limit",
    });

    luma.rateLimitGuests = [];
    expect(await importLuma("jo@pauseai.uk", 0)).toEqual({
      events: 0,
      eventsSynced: 0,
      eventsLeft: 2,
      guestsChanged: 0,
      hostsChanged: 0,
      people: 0,
      contacts: 0,
      // A pass over the contacts begins, and none of it read.
      contactPages: 0,
      eventsTagged: 0,
      supportersAdded: 0,
      linked: 0,
      places: { postcodes: 0, towns: 0, failed: false },
      requests: 0,
      stoppedBy: "time",
    });
    expect((await runs()).at(-1)).toMatchObject({ status: "unchanged" });
  });

  /** A form entry for `email`, signed up `ago`, with what Luma said of registering them for `eventId`. */
  const signedUp = async (email: string, eventId: string, status = "failed", ago = "1 hour") => {
    const { id } = await addRow("form_entries", {
      form: "pausecon-london-2027",
      email,
      created_at: sql(`now() - interval '${ago}'`),
    });
    await addRow("form_entry_luma", { entry_id: id, event_id: eventId, status });
    return id;
  };
  const registering = () =>
    query<{ entry_id: number; event_id: string; status: string }>(
      "SELECT entry_id::int, event_id, status FROM form_entry_luma ORDER BY entry_id, event_id",
    );

  it("registers again anyone Luma failed to register, signed up within three days, for an event still to come, and counts them", async () => {
    const luma = fakeLuma({
      events: [event("evt-1", days(5)), event("evt-past", days(-1)), event("evt-gone", days(5))],
      guests: { "evt-1": [guest(5)] },
    });
    await importLuma("jo@pauseai.uk");
    // Deleted on Luma since, so no longer listed, and marked removed as a full pass would.
    luma.events = luma.events.filter((e) => e.id !== "evt-gone");
    await query("UPDATE luma_events SET removed_at = now() WHERE id = 'evt-gone'");
    const jane = await signedUp("jane.smith@example.com", "evt-1");
    const past = await signedUp("past@example.com", "evt-past");
    const gone = await signedUp("gone@example.com", "evt-gone");
    const old = await signedUp("old@example.com", "evt-1", "failed", "4 days");
    const added = await signedUp("added@example.com", "evt-1", "added");
    // Person 5 registered on Luma themselves since, so the event's guests have them.
    const themselves = await signedUp(" Person5@Example.com ", "evt-1");

    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ registered: 1 });
    expect(luma.added).toEqual(["evt-1:jane.smith@example.com"]);
    expect(await registering()).toEqual([
      { entry_id: jane, event_id: "evt-1", status: "added" },
      { entry_id: past, event_id: "evt-past", status: "failed" },
      { entry_id: gone, event_id: "evt-gone", status: "failed" },
      { entry_id: old, event_id: "evt-1", status: "failed" },
      { entry_id: added, event_id: "evt-1", status: "added" },
      { entry_id: themselves, event_id: "evt-1", status: "failed" },
    ]);
    // The event's guests are read again in the same run, after registering her, to copy her registration.
    expect(luma.requests.lastIndexOf("guests:evt-1")).toBeGreaterThan(luma.requests.indexOf("add:evt-1"));
    expect((await runs()).at(-1)).toMatchObject({ status: "ok", result: { registered: 1 } });

    // Jane is registered now, so the next run asks nothing.
    luma.added = [];
    expect(await importLuma("jo@pauseai.uk")).not.toHaveProperty("registered");
    expect(luma.added).toEqual([]);
  });

  it("registers again before reading guests, so a run Luma's rate limit stops while reading them still does", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(5))] });
    await importLuma("jo@pauseai.uk");
    await setSynced("evt-1", null);
    luma.rateLimitGuests = ["evt-1"];
    await signedUp("jane.smith@example.com", "evt-1");

    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ registered: 1, stoppedBy: "rate-limit" });
    expect(luma.added).toEqual(["evt-1:jane.smith@example.com"]);
  });

  it("leaves a paper sign-up upload's registrations to the upload, which staff send again", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(5))] });
    await importLuma("jo@pauseai.uk");
    const entry = await signedUp("jane.smith@example.com", "evt-1");
    const { id: upload } = await addRow("signup_uploads", {
      filename: "paper.csv",
      signed_on: sql("current_date"),
      event_id: "evt-1",
      imported: 1,
      held_back: 0,
      uploaded_by: "jo@pauseai.uk",
      uploaded_at: sql("now()"),
    });
    await addRow("signup_upload_entries", { entry_id: entry, upload_id: upload, new_entry: true, luma: "failed" });

    expect(await importLuma("jo@pauseai.uk")).not.toHaveProperty("registered");
    expect(luma.added).toEqual([]);
  });

  it("keeps a registration Luma fails again for the next run, as a problem on this one, and leaves it once the run's budget is spent", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(5))], failAdd: true });
    await importLuma("jo@pauseai.uk");
    const jane = await signedUp("jane.smith@example.com", "evt-1");

    expect(await importLuma("jo@pauseai.uk")).not.toHaveProperty("registered");
    // Asked again, as Luma's failure passes by itself, but to no avail.
    expect(new Set(luma.added)).toEqual(new Set(["evt-1:jane.smith@example.com"]));
    expect(luma.added.length).toBeGreaterThan(1);
    expect(await registering()).toEqual([{ entry_id: jane, event_id: "evt-1", status: "failed" }]);
    const [{ problems }] = await query<{ problems: { code: string }[] }>(
      "SELECT problems FROM import_runs ORDER BY id DESC LIMIT 1",
    );
    expect(problems).toEqual([expect.objectContaining({ code: "server.lumaRefusedGuest" })]);
    expect((await eventRows())[0].guests_synced_at).not.toBeNull();

    luma.added = [];
    await importLuma("jo@pauseai.uk", 0);
    expect(luma.added).toEqual([]);
  });

  it("gives new events their owners by the rules, and emails each owner once the run is kept", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
    const sent: { To: string; Subject: string }[] = [];
    server.use(
      http.post("https://api.postmarkapp.com/email", async ({ request }) => {
        sent.push((await request.json()) as { To: string; Subject: string });
        return HttpResponse.json({ ErrorCode: 0, MessageID: "m-1" });
      }),
    );
    for (const email of ["joseph@pauseai.uk", "sean@pauseai.uk"]) {
      await addRow("staff_accounts", { email, added_by: "admin@pauseai.uk" });
    }
    fakeLuma({
      events: [
        event("evt-london", days(3)),
        event("evt-oxford", days(4), { geo_address_json: { city: "Oxford", address: "Somewhere" } }),
      ],
    });
    await importLuma("jo@pauseai.uk");
    expect(await query("SELECT event_id, owner FROM event_owners ORDER BY event_id")).toEqual([
      { event_id: "evt-london", owner: "joseph@pauseai.uk" },
      { event_id: "evt-oxford", owner: "sean@pauseai.uk" },
    ]);
    expect(sent.map((email) => email.To)).toEqual(["joseph@pauseai.uk", "sean@pauseai.uk"]);
  });

  it("at an organisation without Events, gives events no owners, and registers sign-ups its form kept for want of a key", async () => {
    await addRow("staff_accounts", { email: "joseph@pauseai.uk", added_by: "admin@pauseai.uk" });
    const luma = fakeLuma({ events: [event("evt-march", days(30))] });
    await inOrganisation(WITHOUT_EVENTS, async () => {
      await importLuma("jo@pauseai.uk");
      // Signed up long ago, before the organisation had a key: registered whenever it was.
      const { id } = await addRow("form_entries", {
        form: "march-2027-02",
        email: "jane.smith@example.com",
        created_at: sql("now() - interval '30 days'"),
      });
      await addRow("form_entry_luma", { entry_id: id, event_id: "evt-march", status: "not-configured" });
      expect(await importLuma("jo@pauseai.uk")).toMatchObject({ registered: 1 });
      expect(await query("SELECT count(*)::int AS n FROM event_owners")).toEqual([{ n: 0 }]);
    });
    expect(luma.added).toEqual(["evt-march:jane.smith@example.com"]);
  });

  it("copies each event, guest and contact once when runs overlap", async () => {
    fakeLuma({
      events: [event("evt-1", days(1)), event("evt-2", days(2))],
      guests: { "evt-1": [guest(1), guest(2)], "evt-2": [guest(2, { id: "gst-22" }), guest(3)] },
      contacts: [contact(1), contact(4)],
    });
    // The run that goes waits at Luma until the other two have been turned away.
    const { held, start } = heldAtOnce(
      () => runJob("import-luma", "nightly"),
      (run) => run === ANOTHER_RUNNING,
    );
    server.use(
      http.get(`${API}/calendars/events/list`, async () => {
        await held;
      }),
    );
    const results = allResults(await start());
    // One run copied each once: those started while it was going didn't go.
    expect(results.filter((result) => result === ANOTHER_RUNNING)).toHaveLength(2);
    expect(results.find((result) => result !== ANOTHER_RUNNING)).toMatchObject({
      events: 2,
      guestsChanged: 4,
      contacts: 2,
      supportersAdded: 4,
    });
    expect((await guestRows()).map((row) => row.id)).toEqual(["gst-1", "gst-2", "gst-22", "gst-3"]);
    expect(await query("SELECT count(*)::int AS supporters FROM supporters")).toEqual([{ supporters: 4 }]);
    expect(await runs()).toHaveLength(1);
  });

  it("doesn't go, keeping nothing, while a staff member's run is going", async () => {
    const luma = fakeLuma({ events: [event("evt-1", days(1))] });
    await startRunning("import-luma", "jo@pauseai.uk");
    expect(await runJob("import-luma", "nightly")).toBe(ANOTHER_RUNNING);
    expect(luma.requests).toEqual([]);
    expect(await runs()).toEqual([]);
  });

  it("fails the run, keeping nothing, when Luma won't list the events", async () => {
    fakeLuma({ events: [event("evt-1", days(1))], failEvents: true });
    await expect(importLuma("jo@pauseai.uk")).rejects.toThrow("Luma answered 500");
    expect(await eventRows()).toEqual([]);
    expect(await runs()).toMatchObject([
      { status: "failed", error: "Luma answered 500 for /v1/calendars/events/list" },
    ]);
  });

  it("reads every contact, ten pages a run, one pass after another, and the newest first while a pass is going", async () => {
    const contacts = Array.from({ length: 12 }, (_, i) => contact(i + 1));
    const luma = fakeLuma({ contacts, pageSize: 1 });
    const contactRequests = () => luma.requests.filter((r) => r.startsWith("contacts"));
    // A contact from an earlier import that Luma no longer lists: only a finished pass says they've gone.
    await addRow("luma_people", { user_id: "usr-99", email: "person99@example.com", contact_since: sql("now()") });

    // The first run starts the first pass: ten pages, and the cursor kept.
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contacts: 10, contactPages: 10 });
    expect(contactRequests()).toHaveLength(10);
    expect(await query("SELECT cursor, full_pass_at FROM luma_import_state WHERE list = 'contacts'")).toEqual([
      { cursor: "10", full_pass_at: null },
    ]);
    expect(await optOuts()).toEqual([]);

    // The next reads the newest page, nothing new on it, then finishes the pass: two contacts more,
    // and the one it never listed opted out.
    luma.requests.length = 0;
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contacts: 3, contactPages: 3 });
    expect(await optOuts()).toMatchObject([{ address: "person99@example.com", resubscribed_at: null }]);
    expect(contactRequests()).toEqual(["contacts", "contacts@10", "contacts@11"]);
    const [state] = await query<{ cursor: string; full_pass_at: Date | null }>(
      "SELECT cursor, full_pass_at FROM luma_import_state WHERE list = 'contacts'",
    );
    expect(state.cursor).toBe("");
    expect(state.full_pass_at).not.toBeNull();

    // The run after starts the next pass at once.
    luma.requests.length = 0;
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contacts: 0, contactPages: 10 });
    expect(contactRequests()[0]).toBe("contacts");

    // A new contact at the top is read before the pass carries on, and the newest stop at a page with nothing new.
    luma.contacts.unshift(contact(13));
    luma.requests.length = 0;
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contacts: 1, contactPages: 5 });
    expect(contactRequests()).toEqual(["contacts", "contacts@1", "contacts@10", "contacts@11", "contacts@12"]);

    // The newest every page new are read to the end of the list, then the pass from its cursor.
    luma.contacts = [contact(14), contact(15)];
    await query("UPDATE luma_import_state SET cursor = '1' WHERE list = 'contacts'");
    luma.requests.length = 0;
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contacts: 2, contactPages: 3 });
    expect(contactRequests()).toEqual(["contacts", "contacts@1", "contacts@1"]);
  });

  it("reads no more than ten pages of the newest while a pass is going", async () => {
    const luma = fakeLuma({ contacts: Array.from({ length: 12 }, (_, i) => contact(i + 1)), pageSize: 1 });
    await addRow("luma_import_state", { list: "contacts", cursor: "5", pass_started_at: sql("now()") });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contacts: 10, contactPages: 10 });
    expect(luma.requests.filter((r) => r.startsWith("contacts"))).toHaveLength(10);
    expect(await query("SELECT cursor FROM luma_import_state WHERE list = 'contacts'")).toEqual([{ cursor: "5" }]);
  });

  it("keeps a pass's cursor when the run runs out before reading the newest", async () => {
    // Luma's rate limit is near after the events' page, so no contacts are read.
    const luma = fakeLuma({ contacts: [contact(1), contact(2)], pageSize: 1, remaining: 10 });
    await addRow("luma_import_state", { list: "contacts", cursor: "1", pass_started_at: sql("now()") });
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contactPages: 0, stoppedBy: "rate-limit" });
    expect(luma.requests.filter((r) => r.startsWith("contacts"))).toEqual([]);
    expect(await query("SELECT cursor FROM luma_import_state WHERE list = 'contacts'")).toEqual([{ cursor: "1" }]);
  });

  it("doesn't count a full pass of the contacts as done when the run ran out before reading any", async () => {
    // Luma's rate limit is near after the events' page, so the contacts aren't read.
    const luma = fakeLuma({ contacts: [contact(1), contact(2)], pageSize: 1, remaining: 10 });
    expect((await importLuma("jo@pauseai.uk")).stoppedBy).toBe("rate-limit");
    expect(await query("SELECT cursor, full_pass_at FROM luma_import_state WHERE list = 'contacts'")).toEqual([
      { cursor: "", full_pass_at: null },
    ]);
    // The next run, with room, reads the whole pass.
    luma.remaining = undefined;
    luma.requests.length = 0;
    expect((await importLuma("jo@pauseai.uk")).contacts).toBe(2);
    expect(luma.requests.filter((r) => r.startsWith("contacts"))).toEqual(["contacts", "contacts@1"]);
  });

  it("drops a contacts cursor Luma no longer honours, failing that run, and starts the pass again on the next", async () => {
    const luma = fakeLuma({ contacts: [contact(1), contact(2)], pageSize: 1, failContactsCursor: "stale" });
    await addRow("luma_import_state", { list: "contacts", cursor: "stale" });
    await expect(importLuma("jo@pauseai.uk")).rejects.toThrow("Luma answered 500");
    expect(await query("SELECT cursor FROM luma_import_state WHERE list = 'contacts'")).toEqual([{ cursor: "" }]);
    // The newest contacts it read before the cursor failed are kept.
    const contactsKept = () =>
      query("SELECT user_id FROM luma_people WHERE contact_since IS NOT NULL ORDER BY user_id");
    expect(await contactsKept()).toEqual([{ user_id: "usr-1" }, { user_id: "usr-2" }]);
    luma.requests.length = 0;
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contacts: 0, contactPages: 2 });
    expect(luma.requests).toEqual(["events", "contacts", "contacts@1"]);

    // Reading the newest, ahead of the pass, a failure is just a failure: the pass's cursor is kept.
    await query("UPDATE luma_import_state SET cursor = '2' WHERE list = 'contacts'");
    luma.contacts.unshift(contact(3));
    luma.failContactsCursor = "1";
    await expect(importLuma("jo@pauseai.uk")).rejects.toThrow("Luma answered 500");
    expect(await query("SELECT cursor FROM luma_import_state WHERE list = 'contacts'")).toEqual([{ cursor: "2" }]);
  });
  it("opts out a contact a full pass doesn't list, once, and ends that when a later pass lists them again", async () => {
    // Someone who only registered for an event was never a contact, so can't leave.
    const luma = fakeLuma({ events: [event("evt-1", days(1))], guests: { "evt-1": [guest(9)] } });
    await importLuma("jo@pauseai.uk");
    luma.contacts = [contact(1), contact(2), contact(3)];
    expect((await importLuma("jo@pauseai.uk")).contacts).toBe(3);
    expect(await optOuts()).toEqual([]);

    // Person 2 unsubscribes: Luma stops listing them, and the next pass opts them out.
    luma.contacts = [contact(1), contact(3)];
    expect((await importLuma("jo@pauseai.uk")).contacts).toBe(1);
    expect(await optOuts()).toEqual([
      { address: "person2@example.com", source: "luma-contacts", resubscribed_at: null },
    ]);
    // The pass after changes nothing: they're opted out already.
    expect((await importLuma("jo@pauseai.uk")).contacts).toBe(0);
    expect(await optOuts()).toHaveLength(1);

    // They follow again: Luma lists them as before, and the next pass ends the opt-out.
    luma.contacts = [contact(1), contact(2), contact(3)];
    expect((await importLuma("jo@pauseai.uk")).contacts).toBe(1);
    const [back] = await optOuts();
    expect(back.resubscribed_at).not.toBeNull();
  });

  it("keeps an opt-out begun after the pass listed the address, and one for an address another contact still has", async () => {
    // A second Luma account with person 2's address, which Luma stops listing, while the first still is.
    const luma = fakeLuma({ contacts: [contact(1), contact(2), { ...contact(20), email: "person2@example.com" }] });
    await importLuma("jo@pauseai.uk");
    // Person 1 unsubscribes after this pass reads their page; Luma's webhook says so.
    await addRow("opt_outs", {
      address: "person1@example.com",
      list: "events",
      source: "luma-webhook",
      source_ref: "msg_1",
      unsubscribed_at: sql("now() + interval '1 minute'"),
    });
    luma.contacts = [contact(1), contact(2)];
    expect((await importLuma("jo@pauseai.uk")).contacts).toBe(0);
    expect(await optOuts()).toEqual([
      { address: "person1@example.com", source: "luma-webhook", resubscribed_at: null },
    ]);
  });

  it("keeps an opt-out from our own pages though a pass still lists the address, and tries again to take it off the calendar", async () => {
    const luma = fakeLuma({ contacts: [contact(1), contact(2)] });
    await importLuma("jo@pauseai.uk");
    // Person 2 turned events off on the contact preferences page, and Luma failed to take them off.
    await addRow("opt_outs", {
      address: "person2@example.com",
      list: "events",
      source: "preferences",
      source_ref: "p",
      unsubscribed_at: sql("now() - interval '1 minute'"),
    });
    const removed: unknown[] = [];
    server.use(
      http.post(`${API}/calendars/contacts/remove`, async ({ request }) => {
        removed.push(await request.json());
        return HttpResponse.json({});
      }),
    );
    // Only the live site changes the live calendar.
    luma.contacts = [contact(1), contact(2)];
    await importLuma("jo@pauseai.uk");
    expect(removed).toEqual([]);
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    luma.contacts = [contact(1), contact(2)];
    await importLuma("jo@pauseai.uk");
    expect(await optOuts()).toEqual([{ address: "person2@example.com", source: "preferences", resubscribed_at: null }]);
    expect(removed).toEqual([{ email: "person2@example.com" }]);
  });

  it("takes off the calendar anyone a pass lists whom CiviCRM or a spam complaint stops every bulk email to", async () => {
    const everyone = [contact(1), contact(2), contact(3), contact(4), contact(5)];
    const luma = fakeLuma({ contacts: everyone });
    await importLuma("jo@pauseai.uk");
    // Person 1 has "No bulk emails" in CiviCRM, and person 2 "Do not email". Person 3 marked an email of ours as
    // spam. Person 4 unsubscribed on Luma after the pass read their page, which Luma takes them off for by itself.
    await addRow("civicrm_contacts", { contact_id: 1, email: "person1@example.com", no_bulk_email: true });
    await addRow("civicrm_contacts", { contact_id: 2, email: "person2@example.com", do_not_email: true });
    await addRow("opt_outs", {
      address: "person3@example.com",
      list: "bulk",
      source: "postmark-complaint",
      source_ref: "c",
      unsubscribed_at: sql("now() - interval '1 minute'"),
    });
    await addRow("opt_outs", {
      address: "person4@example.com",
      list: "events",
      source: "luma-webhook",
      source_ref: "w",
      unsubscribed_at: sql("now() + interval '1 minute'"),
    });
    const removed: unknown[] = [];
    server.use(
      http.post(`${API}/calendars/contacts/remove`, async ({ request }) => {
        removed.push(await request.json());
        return HttpResponse.json({});
      }),
    );
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    luma.contacts = everyone;
    await importLuma("jo@pauseai.uk");
    expect(removed).toEqual([
      { email: "person1@example.com" },
      { email: "person2@example.com" },
      { email: "person3@example.com" },
    ]);
  });

  it("takes off the calendar only as many as its run has time for, leaving the rest to the next pass", async () => {
    const luma = fakeLuma({ contacts: [contact(1), contact(2)] });
    await importLuma("jo@pauseai.uk");
    await addRow("civicrm_contacts", { contact_id: 1, email: "person1@example.com", no_bulk_email: true });
    await addRow("civicrm_contacts", { contact_id: 2, email: "person2@example.com", no_bulk_email: true });
    // The run's time is up once Luma has taken the first off.
    const clock = performance.now.bind(performance);
    let late = 0;
    const now = vi.spyOn(performance, "now").mockImplementation(() => clock() + late);
    const removed: unknown[] = [];
    server.use(
      http.post(`${API}/calendars/contacts/remove`, async ({ request }) => {
        removed.push(await request.json());
        late = 3_600_000;
        return HttpResponse.json({});
      }),
    );
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    luma.contacts = [contact(1), contact(2)];
    await importLuma("jo@pauseai.uk");
    now.mockRestore();
    expect(removed).toEqual([{ email: "person1@example.com" }]);
  });

  it("reports on its run Luma failing again to take someone off the calendar", async () => {
    const luma = fakeLuma({ contacts: [contact(1), contact(2)] });
    await importLuma("jo@pauseai.uk");
    await addRow("opt_outs", {
      address: "person2@example.com",
      list: "events",
      source: "preferences",
      source_ref: "p",
      unsubscribed_at: sql("now() - interval '1 minute'"),
    });
    server.use(http.post(`${API}/calendars/contacts/remove`, () => new HttpResponse("Down", { status: 500 })));
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    luma.contacts = [contact(1), contact(2)];
    await importLuma("jo@pauseai.uk");
    const [latest] = await query<{ problems: unknown }>("SELECT problems FROM import_runs ORDER BY id DESC LIMIT 1");
    expect(latest.problems).toEqual([
      {
        ...supporterProblems.lumaRemoveFailed(),
        said: "Luma answered 500 for /v1/calendars/contacts/remove: Down",
        kind: "server-error",
      },
    ]);
  });

  it("finishes a pass whose start wasn't noted without opting anyone out", async () => {
    fakeLuma({ contacts: [contact(1), contact(2)], pageSize: 1 });
    await addRow("luma_import_state", { list: "contacts", cursor: "1" });
    await addRow("luma_people", { user_id: "usr-5", email: "person5@example.com", contact_since: sql("now()") });
    // The newest first, both new, then the pass's last page.
    expect(await importLuma("jo@pauseai.uk")).toMatchObject({ contacts: 2, contactPages: 3 });
    expect(await optOuts()).toEqual([]);
  });
});
