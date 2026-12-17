import { afterEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { query } from "@/lib/server/db.server";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { server } from "@/tests/fixtures/msw";
import { addRow, addTestContact, describeWithDatabase, importFromLuma, useTestDatabase } from "@/tests/database";
import { lumaEvent, lumaGuest } from "@/tests/luma-calendar";
import type { FlowLumaGuest } from "@/lib/server/fixtures/flow-luma";
import { linkSupporters } from "./records.server";
import { lookUpPlaces } from "./places.server";

/** A registration for an event, by the event's ID. */
type Registration = [eventId: string, guest: FlowLumaGuest];

/** Luma user `id`'s registrations for `events`, in order, a day apart, giving `postcode` with the first. */
function guest(
  id: string,
  events: string[],
  postcode: string | null = null,
  status: FlowLumaGuest["approval_status"] = "approved",
): Registration[] {
  return events.map((eventId, i) => [
    eventId,
    {
      ...lumaGuest(eventId, { name: id, email: `${id}@example.com`, user: id }, `2026-09-${10 + i}T10:00:00Z`),
      approval_status: status,
      ...(i === 0 && postcode && { registration_answers: [{ label: "What's your postcode?", answer: postcode }] }),
    },
  ]);
}

/**
 * Imports from Luma `events`, each in its city, if it has one, at a point,
 * with its tags, and the `registrations` for them.
 */
function importEvents(events: [id: string, city: string | null, tags?: string[]][], registrations: Registration[]) {
  vi.stubEnv("LUMA_API_KEY", "key");
  return importFromLuma({
    events: events.map(([id, city, tags = []]) =>
      lumaEvent(id, id, "2026-10-01T18:00:00Z", city ? { city } : null, {
        // Luma gives an event held online no position.
        ...(city && { coordinate: { latitude: 53.4, longitude: -2.2 } }),
        tags: tags.map((name) => ({ id: `tag-${name}`, name })),
        guests: registrations.flatMap(([eventId, registration]) => (eventId === id ? [registration] : [])),
      }),
    ),
  });
}

let contacts = 0;

/** A member who gave a city and maybe a postcode. */
async function member(id: string, city: string, postcode: string | null = null) {
  await addTestContact(++contacts, `${id}@example.com`, {
    name: id,
    city,
    postcode: postcode ?? undefined,
    joined: "2026-09-01",
  });
}

const places = () =>
  query<{ email: string; place: string; basis: string; given: string; region: string | null }>(
    `SELECT l.matched_value AS email, p.place, p.basis, p.given, p.region FROM supporter_place p
     JOIN supporter_links l ON l.supporter_id = p.supporter_id ORDER BY 1`,
  );

describeWithDatabase("lookUpPlaces and supporter_place", () => {
  useTestDatabase();
  afterEach(() => vi.unstubAllEnvs());

  it("finds a town in the list of postal codes, by its name and its state, for an organisation whose places aren't looked up", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      const entry = (email: string, city: string) =>
        addRow("form_entries", { form: "march-2027-02", email, name: email, city });
      await entry("jane@example.com", "Lexington, Kentucky");
      await entry("sam@example.com", " austin, tx ");
      // Which Springfield isn't said, Texas has no Nowhere, and Narnia is no state.
      await entry("alex@example.com", "Springfield");
      await entry("pat@example.com", "Nowhere, Texas");
      await entry("kim@example.com", "Lexington, Narnia");
      await linkSupporters();
      // Until the list has its codes, nothing is stored, so no town is taken as not found.
      expect(await lookUpPlaces()).toEqual({ postcodes: 0, towns: 0, failed: false });
      const code = (postcode: string, place: string, region: string, latitude: number, longitude: number) =>
        addRow("postcode_places", { postcode, place, region, latitude, longitude });
      await code("40502", "Lexington", "KY", 38, -84);
      await code("40503", "Lexington", "KY", 39, -85);
      await code("02420", "Lexington", "MA", 42, -71);
      await code("73301", "Austin", "TX", 30, -97);
      await code("62701", "Springfield", "IL", 39, -89);
      // Any request would fail the test: none is answered.
      expect(await lookUpPlaces()).toEqual({ postcodes: 0, towns: 5, failed: false });
      expect(await places()).toEqual([
        { email: "jane@example.com", place: "Lexington", basis: "city", given: "Lexington, Kentucky", region: "KY" },
        { email: "sam@example.com", place: "Austin", basis: "city", given: " austin, tx ", region: "TX" },
      ]);
      // A town is at the middle of its codes, and each is stored once, found or not.
      expect(await query("SELECT latitude, longitude FROM named_places WHERE name = 'lexington, kentucky'")).toEqual([
        { latitude: 38.5, longitude: -84.5 },
      ]);
      expect(await lookUpPlaces()).toEqual({ postcodes: 0, towns: 0, failed: false });
    });
  });

  it("finds a town written another way than the list writes it: its state twice, St. for Saint, punctuation, a nickname", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      const towns = {
        "a@example.com": "Lexington, KY, Kentucky",
        "b@example.com": "St. Louis, Missouri",
        "c@example.com": "Winston Salem, North Carolina",
        "d@example.com": "Lee's Summit, MO",
        "e@example.com": "NYC, New York",
        "f@example.com": "Washington DC, District of Columbia",
        // A state twice that isn't the same one is no town.
        "g@example.com": "Lexington, KY, Massachusetts",
      };
      for (const [email, city] of Object.entries(towns)) {
        await addRow("form_entries", { form: "march-2027-02", email, name: email, city });
      }
      await linkSupporters();
      const code = (postcode: string, place: string, region: string) =>
        addRow("postcode_places", { postcode, place, region, latitude: 40, longitude: -80 });
      await code("40502", "Lexington", "KY");
      await code("02420", "Lexington", "MA");
      await code("63101", "Saint Louis", "MO");
      await code("27101", "Winston-Salem", "NC");
      await code("64063", "Lees Summit", "MO");
      await code("10001", "New York", "NY");
      await code("20001", "Washington", "DC");
      await lookUpPlaces();
      expect((await places()).map((p) => [p.email, p.place, p.region])).toEqual([
        ["a@example.com", "Lexington", "KY"],
        ["b@example.com", "Saint Louis", "MO"],
        ["c@example.com", "Winston-Salem", "NC"],
        ["d@example.com", "Lees Summit", "MO"],
        ["e@example.com", "New York", "NY"],
        ["f@example.com", "Washington", "DC"],
      ]);
    });
  });

  it("looks up nothing for an organisation whose country's places it doesn't, keeping its own list's", async () => {
    await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      await addRow("form_entries", {
        form: "march-2027-02",
        email: "jane@example.com",
        name: "Jane Smith",
        postcode: "94103",
      });
      await linkSupporters();
      await addRow("postcode_places", {
        postcode: "94103",
        place: "San Francisco",
        latitude: 37.77,
        longitude: -122.41,
      });
      // Any request would fail the test: none is answered.
      expect(await lookUpPlaces()).toEqual({ postcodes: 0, towns: 0, failed: false });
      expect(await query("SELECT place FROM postcode_places")).toEqual([{ place: "San Francisco" }]);
    });
  });

  it("places someone by a postcode's first half alone, with no constituency", async () => {
    await member("half", "", "se15");
    await linkSupporters();
    server.use(
      http.post("https://api.postcodes.io/postcodes", () =>
        HttpResponse.json({ result: [{ query: "SE15", result: null }] }),
      ),
      http.get("https://api.postcodes.io/outcodes/SE15", () =>
        HttpResponse.json({
          result: { latitude: 51.47, longitude: -0.06, admin_district: ["Southwark"], country: ["England"] },
        }),
      ),
    );
    await lookUpPlaces();
    expect(await places()).toEqual([
      { email: "half@example.com", place: "Southwark", basis: "postcode", given: "se15", region: "england" },
    ]);
    expect(await query("SELECT constituency, constituency_checked FROM postcode_places")).toEqual([
      { constituency: null, constituency_checked: true },
    ]);
  });

  it("looks up postcodes and towns once, and places each supporter by postcode, city, then a local event", async () => {
    // The import looks up its guests' postcode, kept as the UK keeps one, and its events' towns.
    const imported = await importEvents(
      [
        ["evt-manchester", "Manchester", ["Manchester"]],
        ["evt-march", "London", ["Big events"]],
        ["evt-online", null, ["Online"]],
      ],
      [
        ...guest("by-postcode", ["evt-manchester"], "m1 1ae"),
        ...guest("by-event", ["evt-manchester", "evt-march", "evt-online"]),
        ...guest("by-march", ["evt-march"]),
        ...guest("declined", ["evt-manchester"], null, "declined"),
      ],
    );
    expect(imported.places).toEqual({ postcodes: 1, towns: 2, failed: false });
    await member("by-city", "Cardiff", "ZZ99ZZ");
    // A town postcodes.io doesn't know: kept as looked up, placing no one.
    await member("unknown-town", "Nowhere Fixture");
    await linkSupporters();

    expect(await lookUpPlaces()).toEqual({ postcodes: 1, towns: 2, failed: false });
    expect(await query("SELECT postcode, place, constituency_checked FROM postcode_places ORDER BY 1")).toEqual([
      { postcode: "M11AE", place: "Manchester", constituency_checked: true },
      { postcode: "ZZ99ZZ", place: null, constituency_checked: true },
    ]);
    expect((await query("SELECT name FROM named_places ORDER BY 1")).map((r) => r.name)).toEqual([
      "cardiff",
      "london",
      "manchester",
      "nowhere fixture",
    ]);
    expect(await places()).toEqual([
      { email: "by-city@example.com", place: "Cardiff", basis: "city", given: "Cardiff", region: "wales" },
      {
        email: "by-event@example.com",
        place: "Manchester",
        basis: "event",
        given: "evt-manchester",
        region: "england",
      },
      { email: "by-postcode@example.com", place: "Manchester", basis: "postcode", given: "M1 1AE", region: "england" },
    ]);
    // Nothing new to look up.
    expect(await lookUpPlaces()).toEqual({ postcodes: 0, towns: 0, failed: false });
  });

  it("places someone who registered for two events at once by the same one, whichever was written first", async () => {
    const events: [string, string][] = [
      ["evt-manchester", "Manchester"],
      ["evt-cardiff", "Cardiff"],
    ];
    const registration = (id: string, eventId: string): Registration => [
      eventId,
      lumaGuest(eventId, { name: id, email: `${id}@example.com`, user: id }, "2026-09-10T10:00:00Z"),
    ];
    // Each registers for one event, then, once the import has read it, the other.
    const first = [registration("cardiff-first", "evt-cardiff"), registration("manchester-first", "evt-manchester")];
    await importEvents(events, first);
    // Due their guests read again, as when a run registers someone for them.
    await query("UPDATE luma_events SET guests_synced_at = NULL");
    await importEvents(events, [
      ...first,
      registration("cardiff-first", "evt-manchester"),
      registration("manchester-first", "evt-cardiff"),
    ]);
    expect(await places()).toEqual([
      { email: "cardiff-first@example.com", place: "Cardiff", basis: "event", given: "evt-cardiff", region: "wales" },
      {
        email: "manchester-first@example.com",
        place: "Cardiff",
        basis: "event",
        given: "evt-cardiff",
        region: "wales",
      },
    ]);
  });

  it("looks up again a postcode looked up before constituencies were kept, for its constituency", async () => {
    await member("westminster", "London", "SW1A 1AA");
    await linkSupporters();
    await addRow("postcode_places", {
      postcode: "SW1A1AA",
      latitude: 51.5,
      longitude: -0.14,
      place: "Westminster",
      region: "england",
    });
    expect(await lookUpPlaces()).toMatchObject({ postcodes: 1 });
    expect(await query("SELECT constituency, constituency_checked FROM postcode_places")).toEqual([
      { constituency: "Cities of London and Westminster", constituency_checked: true },
    ]);
    expect(await lookUpPlaces()).toMatchObject({ postcodes: 0 });
  });

  it("stops when postcodes.io fails, keeping what it stored", async () => {
    await member("one", "Leeds", "M1 1AE");
    await linkSupporters();
    server.use(http.get("https://api.postcodes.io/places", () => new HttpResponse(null, { status: 500 })));
    expect(await lookUpPlaces()).toEqual({ postcodes: 1, towns: 0, failed: true });
    expect(await query("SELECT count(*)::int AS n FROM named_places")).toEqual([{ n: 0 }]);
  });
});
