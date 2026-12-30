import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { takeRefused } from "@/tests/refused-answers";
import { inRun } from "@/lib/server/run-store.server";
import { wholeLumaEvent } from "@/lib/server/fixtures/luma-shapes";
import { lumaProblems } from "./luma-copy";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import {
  applyEventTag,
  eventsOrNone,
  getEvents,
  listCalendarContacts,
  listCalendarEvents,
  listEventTags,
  removeCalendarContact,
} from "./luma-calendar.server";

const CALENDAR = "https://public-api.luma.com/v1/calendars/events/list";

/** Answers the calendar request with these events, each with the rest of what Luma's API lists. */
function calendar(...entries: Parameters<typeof wholeLumaEvent>[0][]) {
  server.use(http.get(CALENDAR, () => HttpResponse.json({ entries: entries.map(wholeLumaEvent), has_more: false })));
}

describe("getEvents", () => {
  /** PauseAI UK's events, which a test expects Luma to give. */
  async function listed(period?: "future" | "past") {
    const events = await getEvents(PAUSEAI_UK_ORGANISATION, period);
    expect(events).not.toBeNull();
    return events!;
  }

  beforeEach(() => {
    vi.stubEnv("LUMA_API_KEY", "k");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("asks for upcoming events from the start of today, soonest first, with the key", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-21T15:30:00Z"), toFake: ["Date"] });
    let request: Request | undefined;
    server.use(
      http.get(CALENDAR, ({ request: r }) => {
        request = r;
        return undefined;
      }),
    );
    const events = await listed();
    const params = new URL(request!.url).searchParams;
    expect(params.get("after")).toBe("2026-11-21T00:00:00.000Z");
    expect(params.has("before")).toBe(false);
    expect(params.get("sort_direction")).toBe("asc");
    expect(params.getAll("access")).toEqual(["manage", "view"]);
    expect(request!.headers.get("x-luma-api-key")).toBe("k");
    expect(events[0].url).toBe("fixture-london-protest");
  });

  it("asks for past events before today, most recent first", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-21T15:30:00Z"), toFake: ["Date"] });
    let url: URL | undefined;
    server.use(
      http.get(CALENDAR, ({ request }) => {
        url = new URL(request.url);
        return undefined;
      }),
    );
    const events = await listed("past");
    expect(url?.searchParams.get("before")).toBe("2026-11-21T00:00:00.000Z");
    expect(url?.searchParams.get("sort_direction")).toBe("desc");
    expect(events[0].url).toBe("fixture-past-london-march");
  });

  it("gives null without an API key, without calling Luma", async () => {
    vi.stubEnv("LUMA_API_KEY", "");
    let called = false;
    server.use(
      http.get(CALENDAR, () => {
        called = true;
        return HttpResponse.json({});
      }),
    );
    expect(
      await inRun(async (run) => ({
        events: await getEvents(PAUSEAI_UK_ORGANISATION),
        reported: run.problems.map((problem) => problem.code),
      })),
    ).toEqual({ events: null, reported: [lumaProblems.lumaEventsDown().code] });
    expect(called).toBe(false);
  });

  it("gives the site's shape: the slug as url, and the address as geo_address_info", async () => {
    calendar(
      {
        url: "https://luma.com/pauseai-nov26",
        name: "March",
        start_at: "2030-01-01T12:00:00Z",
        visibility: "public",
        geo_address_json: { address: "All Souls' Place", city: "London", region: null, country: "United Kingdom" },
      },
      {
        url: "already-a-slug",
        name: "Call",
        start_at: "2030-01-02T18:00:00Z",
        visibility: "public",
        geo_address_json: null,
      },
    );
    expect(await listed()).toEqual([
      {
        url: "pauseai-nov26",
        name: "March",
        start_at: "2030-01-01T12:00:00Z",
        timezone: "Europe/London",
        cover_url: "",
        location_type: "offline",
        geo_address_info: {
          address: "All Souls' Place",
          city: "London",
          region: undefined,
          country: "United Kingdom",
        },
      },
      {
        url: "already-a-slug",
        name: "Call",
        start_at: "2030-01-02T18:00:00Z",
        timezone: "Europe/London",
        cover_url: "",
        location_type: "online",
      },
    ]);
  });

  it("gives an in-person event its place, when Luma has one", async () => {
    const event = { name: "E", start_at: "2030-01-01T00:00:00Z", visibility: "public" };
    calendar(
      { ...event, url: "placed", coordinate: { latitude: 51.5, longitude: -0.12 } },
      { ...event, url: "no-coordinate", coordinate: null },
    );
    expect((await listed()).map((e) => [e.url, e.place])).toEqual([
      ["placed", { latitude: 51.5, longitude: -0.12 }],
      ["no-coordinate", undefined],
    ]);
  });

  it("gives only the town and no place when the location is for guests only", async () => {
    calendar({
      url: "secret-venue",
      name: "Meeting",
      start_at: "2030-01-01T18:00:00Z",
      visibility: "public",
      location_visibility: "guests-only",
      geo_address_json: { address: "12 Private Road", city: "Bristol", region: "England", country: "United Kingdom" },
      coordinate: { latitude: 51.45, longitude: -2.59 },
    });
    expect(await listed()).toMatchObject([
      {
        url: "secret-venue",
        name: "Meeting",
        start_at: "2030-01-01T18:00:00Z",
        geo_address_info: { address: undefined, city: "Bristol", region: "England", country: "United Kingdom" },
        place: undefined,
      },
    ]);
  });

  it("leaves out what an address has none of", async () => {
    calendar({
      url: "unplaced",
      geo_address_json: { address: "Venue TBD", city: null, region: "Scotland", country: null },
    });
    expect((await listed()).map((e) => e.geo_address_info)).toEqual([{ address: "Venue TBD", region: "Scotland" }]);
  });

  it("lists only public events", async () => {
    calendar(
      { url: "public", name: "A", start_at: "2030-01-01T00:00:00Z", visibility: "public" },
      { url: "members", name: "B", start_at: "2030-01-01T00:00:00Z", visibility: "members-only" },
      { url: "private", name: "C", start_at: "2030-01-01T00:00:00Z", visibility: "private" },
    );
    expect((await listed()).map((e) => e.url)).toEqual(["public"]);
  });

  it("gives no address for an event Luma has only the town of", async () => {
    calendar({ url: "ours", geo_address_json: { address: null, city: "Leeds" } });
    expect((await listed())[0].geo_address_info).toEqual({ city: "Leeds" });
  });

  it("leaves out an event on another site, which Luma says nothing of who may see", async () => {
    calendar({ url: "ours" }, { url: "https://example.org/theirs", platform: "external" });
    expect((await listed()).map((e) => e.url)).toEqual(["ours"]);
  });

  it("gives null, saying which field, when Luma leaves one out or renames it", async () => {
    const { start_at: starts_at, ...rest } = wholeLumaEvent({});
    server.use(http.get(CALENDAR, () => HttpResponse.json({ entries: [{ ...rest, starts_at }], has_more: false })));
    expect(
      await inRun(async (run) => ({
        events: await getEvents(PAUSEAI_UK_ORGANISATION),
        why: run.problems.map((problem) => problem.said),
      })),
    ).toEqual({ events: null, why: [expect.stringContaining("entries.0.start_at")] });
    expect(takeRefused()).toHaveLength(1);
  });

  it("gives null when Luma rejects the key", async () => {
    server.use(http.get(CALENDAR, () => new HttpResponse(null, { status: 401 })));
    expect(await getEvents(PAUSEAI_UK_ORGANISATION)).toBeNull();
  });

  it("gives null when the request fails", async () => {
    server.use(http.get(CALENDAR, () => HttpResponse.error()));
    expect(await getEvents(PAUSEAI_UK_ORGANISATION)).toBeNull();
  });
});

describe("eventsOrNone", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("gives the events, or none when they can't be had", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    expect((await eventsOrNone(PAUSEAI_UK_ORGANISATION)).length).toBeGreaterThan(0);
    vi.stubEnv("LUMA_API_KEY", "");
    expect(await eventsOrNone(PAUSEAI_UK_ORGANISATION)).toEqual([]);
  });
});

describe("listCalendarEvents", () => {
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "k"));
  afterEach(() => vi.unstubAllEnvs());

  it("asks for every event newest first, ours and others', and reads the fixture's, public or not, with their IDs", async () => {
    let request: Request | undefined;
    server.use(
      http.get(CALENDAR, ({ request: r }) => {
        request = r;
        return undefined;
      }),
    );
    const page = await listCalendarEvents();
    const params = new URL(request!.url).searchParams;
    expect(params.get("sort_direction")).toBe("desc");
    expect(params.has("before")).toBe(false);
    expect(params.has("after")).toBe(false);
    expect(params.get("pagination_limit")).toBe("50");
    expect(params.get("pagination_cursor")).toBeNull();
    expect(params.getAll("access")).toEqual(["manage", "view"]);
    expect(page.entries).toHaveLength(11);
    expect(page.entries[0]).toMatchObject({
      id: "evt-fixture-london-protest",
      url: "fixture-london-protest",
      access: "manage",
      place: { latitude: 51.5007, longitude: -0.1263 },
      tags: ["Big events", "London"],
      visibility: "public",
      requireApproval: false,
    });
    expect(page.entries.find((e) => e.id === "evt-fixture-private-planning")).toMatchObject({
      visibility: "private",
      requireApproval: true,
    });
    expect(page.nextCursor).toBeUndefined();
  });

  it("passes the cursor on, and reads who runs each, its tags, who can see it and whether it needs approval", async () => {
    let cursor: string | null = null;
    server.use(
      http.get(CALENDAR, ({ request }) => {
        cursor = new URL(request.url).searchParams.get("pagination_cursor");
        return HttpResponse.json({
          entries: [
            wholeLumaEvent({ id: "evt-theirs", access: "view", tags: [{ name: "Online" }] }),
            wholeLumaEvent({ id: "evt-private", visibility: "private", require_approval: true }),
            wholeLumaEvent({ id: "evt-members", visibility: "members-only" }),
            wholeLumaEvent({ id: "evt-unknown", visibility: "friends-of-friends" }),
            // One on another site, of which Luma's API gives these fields alone.
            {
              platform: "external",
              id: "evt-elsewhere",
              url: "https://example.org/elsewhere",
              name: "Elsewhere",
              start_at: "2026-01-01T00:00:00Z",
              created_at: "2026-01-01T00:00:00Z",
              timezone: "Europe/London",
              geo_address_json: null,
              coordinate: null,
              tags: [],
            },
          ],
          has_more: true,
          next_cursor: "c3",
        });
      }),
    );
    const page = await listCalendarEvents("c2");
    expect(cursor).toBe("c2");
    expect(page.entries.map((e) => [e.id, e.access, e.tags, e.visibility, e.requireApproval])).toEqual([
      ["evt-theirs", "view", ["Online"], "public", false],
      ["evt-private", "manage", [], "private", true],
      ["evt-members", "manage", [], "members-only", false],
      // One the site doesn't know is taken as private.
      ["evt-unknown", "manage", [], "private", false],
      ["evt-elsewhere", "manage", [], "private", false],
    ]);
    expect(page.nextCursor).toBe("c3");
  });

  it("keeps each event's location whole, the venue too when Luma shows it only to guests, and who it's shown to", async () => {
    const home = {
      address: "12 Example Street",
      full_address: "12 Example Street, Leicester LE1 1AA, UK",
      city: "Leicester",
      region: "England",
      country: "United Kingdom",
      google_maps_place_id: "place-1",
    };
    calendar(
      {
        id: "evt-home",
        url: "h",
        name: "H",
        start_at: "2026-01-01T00:00:00Z",
        geo_address_json: home,
        location_visibility: "guests-only",
      },
      {
        id: "evt-online",
        url: "o",
        name: "O",
        start_at: "2026-01-01T00:00:00Z",
        geo_address_json: null,
        location_visibility: "public",
      },
    );
    const page = await listCalendarEvents();
    expect(page.entries.map((e) => [e.id, e.location, e.locationVisibility])).toEqual([
      ["evt-home", home, "guests-only"],
      ["evt-online", null, "public"],
    ]);
    // What the site's own pages are given still leaves the address out.
    expect(page.entries[0].geo_address_info).toEqual({
      city: "Leicester",
      region: "England",
      country: "United Kingdom",
    });
  });
});

describe("listCalendarContacts", () => {
  const CONTACTS = "https://public-api.luma.com/v1/calendars/contacts/list";
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "k"));
  afterEach(() => vi.unstubAllEnvs());

  it("asks for the contacts newest first, and reads the fixture's", async () => {
    let request: Request | undefined;
    server.use(
      http.get(CONTACTS, ({ request: r }) => {
        request = r;
        return undefined;
      }),
    );
    const page = await listCalendarContacts();
    const params = new URL(request!.url).searchParams;
    expect(params.get("sort_column")).toBe("created_at");
    expect(params.get("sort_direction")).toBe("desc");
    expect(params.get("pagination_cursor")).toBeNull();
    expect(page.entries).toEqual([
      {
        userId: "usr-fixture-3",
        email: "alex.fixture@example.com",
        name: "Alex Fixture",
        createdAt: "2026-10-01T09:00:00.000Z",
      },
      {
        userId: "usr-fixture-1",
        email: "jane.fixture@example.com",
        name: "Jane Fixture",
        createdAt: "2026-09-20T09:00:00.000Z",
      },
    ]);
    expect(page.nextCursor).toBe("page-2");
    expect((await listCalendarContacts("page-2")).entries).toHaveLength(1);
  });

  it("gives an empty name to a contact Luma has none for", async () => {
    server.use(
      http.get(CONTACTS, () =>
        HttpResponse.json({
          entries: [{ user_id: "usr-a", email: "a@example.com", name: null, created_at: "2026-01-01T00:00:00Z" }],
          has_more: false,
        }),
      ),
    );
    expect((await listCalendarContacts()).entries).toEqual([
      { userId: "usr-a", email: "a@example.com", name: "", createdAt: "2026-01-01T00:00:00Z" },
    ]);
  });
});

describe("removeCalendarContact", () => {
  const REMOVE = "https://public-api.luma.com/v1/calendars/contacts/remove";
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "k"));
  afterEach(() => vi.unstubAllEnvs());

  /** Luma answers the removal with this status and body. */
  const answer = (status: number, body?: unknown) =>
    server.use(
      http.post(REMOVE, () =>
        body === undefined ? new HttpResponse(null, { status }) : HttpResponse.json(body, { status }),
      ),
    );

  it("asks Luma to remove the address", async () => {
    let sent: unknown;
    server.use(
      http.post(REMOVE, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({});
      }),
    );
    await removeCalendarContact("jane.smith@example.com");
    expect(sent).toEqual({ email: "jane.smith@example.com" });
  });

  it("is done when Luma says the address isn't a contact, as it's off the calendar already", async () => {
    // Luma's answer, word for word, to removing an address that was never on the calendar.
    answer(404, { message: "We couldn’t find that contact on your calendar.", code: null });
    await expect(removeCalendarContact("jane.smith@example.com")).resolves.toBeUndefined();
  });

  it("throws on any other refusal, a 404 for a path Luma doesn't know among them", async () => {
    answer(404, { message: "Not found." });
    await expect(removeCalendarContact("jane.smith@example.com")).rejects.toThrow(
      "Luma answered 404 for /v1/calendars/contacts/remove: Not found.",
    );
    answer(404);
    await expect(removeCalendarContact("jane.smith@example.com")).rejects.toThrow("Luma answered 404");
    answer(500, { message: "We couldn’t find that contact on your calendar." });
    await expect(removeCalendarContact("jane.smith@example.com")).rejects.toThrow("Luma answered 500");
    answer(429);
    await expect(removeCalendarContact("jane.smith@example.com")).rejects.toMatchObject({ retryAfter: 60 });
  });
});

describe("event tags", () => {
  const TAGS = "https://public-api.luma.com/v1/calendars/event-tags";
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "key"));
  afterEach(() => vi.unstubAllEnvs());

  it("lists the calendar's tags by name", async () => {
    server.use(
      http.get(`${TAGS}/list`, () => HttpResponse.json({ entries: [{ id: "t1", name: "London" }], has_more: false })),
    );
    await expect(listEventTags()).resolves.toEqual(["London"]);
  });

  it("applies a tag to an event, and throws if Luma skips it as not on the calendar", async () => {
    let sent: unknown;
    server.use(
      http.post(`${TAGS}/apply`, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ applied_count: 1, skipped_count: 0 });
      }),
    );
    await applyEventTag("London", "evt-1");
    expect(sent).toEqual({ tag: "London", event_ids: ["evt-1"] });
    server.use(http.post(`${TAGS}/apply`, () => HttpResponse.json({ applied_count: 0, skipped_count: 1 })));
    await expect(applyEventTag("London", "evt-1")).rejects.toThrow("isn't on the calendar");
  });
});
