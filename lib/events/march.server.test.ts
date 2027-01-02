import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { lumaEventPage } from "@/tests/luma-answers";
import { takeRefused } from "@/tests/refused-answers";
import { currentOrganisation, givenOrganisation } from "@/lib/server/organisation.server";
import { registerProblemKeeper } from "@/lib/server/problems.server";
import { MARCHES } from "@/lib/marches";
import {
  freezeMarchesNow,
  freezeGuests,
  freezeSignupCount,
  freezeSignupCounts,
  marchGuests,
  marchNow,
  marchSignupCount,
} from "./march.server";

// Each organisation's key names it, so a test can see whose key a count was asked with.
vi.mock("@/lib/server/organisation-keys.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/organisation-keys.server")>()),
  organisationKey: async () => `key-for-${(await currentOrganisation()).slug}`,
}));

/** Answers Luma's event with `guests` going, keeping the event and the key it was asked with in `asked`. */
function countOf(guests: number, asked: { event?: string | null; key?: string | null }) {
  server.use(
    http.get("https://public-api.luma.com/v1/events/get", ({ request }) => {
      asked.event = new URL(request.url).searchParams.get("event_id");
      asked.key = request.headers.get("x-luma-api-key");
      return HttpResponse.json({ guest_counts: { approved: { guests, tickets: guests } } });
    }),
  );
}

afterEach(() => vi.unstubAllEnvs());

describe("marchSignupCount", () => {
  it.each(["production", "deploy-preview"])("counts the march's own event's guests on %s", async (context) => {
    vi.stubEnv("DEPLOY_CONTEXT", context);
    const asked = {};
    countOf(42, asked);
    expect(await marchSignupCount("uk-2027-04")).toBe(42);
    expect(asked).toEqual({ event: "evt-KUmBRhl5Kha9DKj", key: "key-for-pauseai-uk" });
  });

  it("counts each march's own event, with its organisation's key", async () => {
    const asked = {};
    countOf(1113, asked);
    expect(await marchSignupCount("uk-2026-11")).toBe(1113);
    expect(asked).toEqual({ event: "evt-1HKCXSHaJqGO3Bg", key: "key-for-pauseai-uk" });
    countOf(310, asked);
    expect(await marchSignupCount("freeze-2027-02")).toBe(310);
    expect(asked).toEqual({ event: "evt-bIbpR6iCtyjwORE", key: "key-for-safeai-us" });
  });
});

/** Answers Luma's event with each event's guests in `guests`, and a failure for any other, keeping the key each was asked with in `keys`. */
function countsOf(guests: Record<string, number>, keys: Record<string, string | null> = {}) {
  server.use(
    http.get("https://public-api.luma.com/v1/events/get", ({ request }) => {
      const event = new URL(request.url).searchParams.get("event_id") ?? "";
      keys[event] = request.headers.get("x-luma-api-key");
      if (!(event in guests)) return new HttpResponse(null, { status: 500 });
      return HttpResponse.json({ guest_counts: { approved: { guests: guests[event], tickets: guests[event] } } });
    }),
  );
}

describe("freezeSignupCount", () => {
  const london = MARCHES["uk-2027-04"].lumaEventId;
  const sanFrancisco = MARCHES["freeze-2027-02"].lumaEventId;
  const newYork = MARCHES["freeze-new-york"].lumaEventId;
  const oslo = MARCHES["freeze-oslo"].lumaEventId;
  const berlin = MARCHES["freeze-berlin"].lumaEventId;
  const munich = MARCHES["freeze-munich"].lumaEventId;
  const canberra = MARCHES["freeze-canberra"].lumaEventId;

  it("adds together the guests of each place's march, each asked with its own organisation's key", async () => {
    const keys = {};
    countsOf(
      { [london]: 1234, [sanFrancisco]: 310, [newYork]: 56, [oslo]: 13, [berlin]: 21, [munich]: 9, [canberra]: 7 },
      keys,
    );
    expect(await freezeSignupCount()).toBe(1650);
    expect(keys).toEqual({
      [london]: "key-for-pauseai-uk",
      [sanFrancisco]: "key-for-safeai-us",
      [newYork]: "key-for-safeai-us",
      [oslo]: "key-for-safeai-us",
      [berlin]: "key-for-safeai-us",
      [munich]: "key-for-safeai-us",
      [canberra]: "key-for-safeai-us",
    });
  });

  it("counts each march on its own, with none for a place with no march, or for a march Luma can't say of", async () => {
    countsOf({ [sanFrancisco]: 310 });
    expect(await freezeSignupCounts()).toEqual({
      "san-francisco": 310,
      "new-york": null,
      london: null,
      oslo: null,
      berlin: null,
      munich: null,
      canberra: null,
      elsewhere: null,
    });
  });

  it("leaves out a march Luma can't say of, and is null when it can say of none", async () => {
    countsOf({ [london]: 1234 });
    expect(await freezeSignupCount()).toBe(1234);
    countsOf({});
    expect(await freezeSignupCount()).toBeNull();
  });
});

describe("marchGuests", () => {
  it.each([
    ["uk-2027-04", "evt-KUmBRhl5Kha9DKj"],
    ["uk-2026-11", "evt-1HKCXSHaJqGO3Bg"],
    ["freeze-2027-02", "evt-bIbpR6iCtyjwORE"],
  ] as const)("gives the guests Luma features for %s's own event", async (id, event) => {
    let asked: string | null = null;
    server.use(
      http.get("https://api.lu.ma/event/get", ({ request }) => {
        asked = new URL(request.url).searchParams.get("event_api_id");
        return lumaEventPage({ guest_count: 1, featured_guests: [{ name: "Jane Fixture", avatar_url: null }] });
      }),
    );
    expect(await marchGuests(id)).toEqual([{ name: "Jane Fixture", avatar: null }]);
    expect(asked).toBe(event);
  });

  it("gives none when Luma can't say", async () => {
    server.use(http.get("https://api.lu.ma/event/get", () => new HttpResponse(null, { status: 500 })));
    expect(await marchGuests("uk-2027-04")).toEqual([]);
  });
});

describe("freezeGuests", () => {
  /** Answers Luma's page for each event with the guests `featured` has for it, and errs for any other. */
  const featuring = (featured: Record<string, string[]>) =>
    server.use(
      http.get("https://api.lu.ma/event/get", ({ request }) => {
        const names = featured[new URL(request.url).searchParams.get("event_api_id")!];
        if (!names) return new HttpResponse(null, { status: 500 });
        return HttpResponse.json({
          event: { name: "", start_at: "", end_at: "", timezone: "" },
          guest_count: names.length,
          featured_guests: names.map((name) => ({ name, avatar_url: null })),
        });
      }),
    );
  const sanFrancisco = MARCHES["freeze-2027-02"].lumaEventId;
  const newYork = MARCHES["freeze-new-york"].lumaEventId;
  const london = MARCHES["uk-2027-04"].lumaEventId;

  it("takes a guest of each city's march in turn, and someone featured for two of them once", async () => {
    featuring({ [sanFrancisco]: ["Ana", "Jane", "Kim"], [newYork]: ["Tom"], [london]: ["Jane", "Sam"] });
    expect((await freezeGuests()).map((guest) => guest.name)).toEqual(["Ana", "Tom", "Jane", "Sam", "Kim"]);
  });

  it("leaves out a march Luma can't say of, and gives none when it can say of none", async () => {
    featuring({ [london]: ["Jane"] });
    expect((await freezeGuests()).map((guest) => guest.name)).toEqual(["Jane"]);
    featuring({});
    expect(await freezeGuests()).toEqual([]);
  });
});

/** Answers Luma's page for an event with `event`, its name and zone empty unless it gives them, keeping the event it was asked about in `asked`. */
function pageOf(event: object | undefined, asked: { event?: string | null } = {}) {
  server.use(
    http.get("https://api.lu.ma/event/get", ({ request }) => {
      asked.event = new URL(request.url).searchParams.get("event_api_id");
      return lumaEventPage({}, event ? { name: "", timezone: "", ...event } : null);
    }),
  );
}

describe("marchNow", () => {
  const london = MARCHES["uk-2027-04"];

  it("is the march when its Luma event says it is, in every way the pages say when, so a date moved on Luma reaches them", async () => {
    const asked = {};
    pageOf(
      { start_at: "2027-04-10T11:00:00.000Z", end_at: "2027-04-10T14:00:00.000Z", timezone: "Europe/London" },
      asked,
    );
    expect(await marchNow("uk-2027-04")).toEqual({
      ...london,
      startAt: "2027-04-10T11:00:00.000Z",
      endAt: "2027-04-10T14:00:00.000Z",
      dateLong: "Saturday 10th April, 2027",
      dateShort: "Sat 10 Apr 2027",
      dateWritten: "10th April 2027",
      dateIso: "2027-04-10",
      time: "12:00 PM - 3:00 PM",
      zone: "BST",
    });
    expect(asked).toEqual({ event: london.lumaEventId });
  });

  it("is called what its Luma event is called, without the year at its end, so a march renamed on Luma is renamed on the pages", async () => {
    pageOf({
      name: "March for a Pause 2027",
      start_at: london.startAt,
      end_at: london.endAt,
      timezone: london.timeZone,
    });
    expect(await marchNow("uk-2027-04")).toEqual({ ...london, name: "March for a Pause" });
  });

  it("takes the event's name where its times can't be taken, and is called what's written where Luma gives no name", async () => {
    pageOf({ name: "March for a Pause 2027", start_at: "soon", end_at: "later" });
    expect(await marchNow("uk-2027-04")).toEqual({ ...london, name: "March for a Pause" });
    pageOf({ name: " ", start_at: "2027-04-10T11:00:00Z", end_at: "2027-04-10T14:00:00Z" });
    expect(await marchNow("uk-2027-04")).toMatchObject({ name: london.name, dateShort: "Sat 10 Apr 2027" });
  });

  it("is in the zone written where Luma names none, or none the clocks know", async () => {
    pageOf({ start_at: "2027-03-13T20:00:00Z", end_at: "2027-03-13T23:00:00Z", timezone: "Mars/Olympus" });
    expect(await marchNow("freeze-2027-02")).toMatchObject({ timeZone: "America/Los_Angeles", zone: "PT" });
    pageOf({ start_at: "2027-03-20T19:00:00Z", end_at: "2027-03-20T22:00:00Z" });
    expect(await marchNow("freeze-2027-02")).toMatchObject({
      timeZone: "America/Los_Angeles",
      dateLong: "Saturday, March 20, 2027",
    });
  });

  it("is as written with what the fixture's Luma says, which is the same", async () => {
    expect(await marchNow("uk-2027-04")).toEqual(london);
    expect(await marchNow("freeze-2027-02")).toEqual(MARCHES["freeze-2027-02"]);
  });

  it.each([
    ["no event", undefined],
    ["no start", { start_at: undefined, end_at: "2027-04-10T14:00:00Z" }],
    ["no end", { start_at: "2027-04-10T11:00:00Z", end_at: undefined }],
  ])("is as written when Luma gives %s", async (_what, event) => {
    pageOf(event);
    expect(await marchNow("uk-2027-04")).toEqual(london);
    expect(takeRefused()).toHaveLength(1);
  });

  it.each([
    ["Luma errs", null],
    ["its end isn't after its start", { start_at: "2027-04-10T11:00:00Z", end_at: "2027-04-10T11:00:00Z" }],
    ["a time isn't a moment", { start_at: "soon", end_at: "2027-04-10T14:00:00Z" }],
  ])("is as written when %s", async (_what, event) => {
    if (event === null)
      server.use(http.get("https://api.lu.ma/event/get", () => new HttpResponse(null, { status: 500 })));
    else pageOf(event);
    expect(await marchNow("uk-2027-04")).toEqual(london);
  });

  it("is as written for a march that's over, without asking Luma", async () => {
    const asked: { event?: string | null } = {};
    pageOf({ start_at: "2027-04-10T11:00:00Z", end_at: "2027-04-10T14:00:00Z" }, asked);
    expect(await marchNow("uk-2026-11")).toEqual(MARCHES["uk-2026-11"]);
    expect(asked).toEqual({});
  });
});

describe("Luma failing to say of a march", () => {
  afterEach(() => registerProblemKeeper(undefined));

  it.each([
    ["uk-2027-04", "pauseai-uk"],
    ["freeze-2027-02", "safeai-us"],
  ] as const)("is a problem of %s's organisation, %s", async (id, slug) => {
    const whose: (string | undefined)[] = [];
    registerProblemKeeper(() => whose.push(givenOrganisation()?.slug));
    server.use(http.get("https://api.lu.ma/event/get", () => new HttpResponse(null, { status: 500 })));
    await marchNow(id);
    await marchGuests(id);
    expect(whose).toEqual([slug, slug]);
  });
});

describe("freezeMarchesNow", () => {
  it("says of each march the March to Freeze AI's form signs people up for what its words say, as it stands", async () => {
    server.use(
      http.get("https://api.lu.ma/event/get", ({ request }) =>
        new URL(request.url).searchParams.get("event_api_id") === MARCHES["uk-2027-04"].lumaEventId
          ? lumaEventPage({}, { name: "", start_at: "2027-04-10T11:00:00Z", end_at: "2027-04-10T14:00:00Z" })
          : new HttpResponse(null, { status: 500 }),
      ),
    );
    expect(await freezeMarchesNow()).toEqual({
      "san-francisco": {
        name: "March to Freeze AI",
        city: "San Francisco",
        dateLong: "Saturday, March 13, 2027",
        time: MARCHES["freeze-2027-02"].time,
        zone: "PT",
      },
      "new-york": {
        name: "March to Freeze AI",
        city: "New York",
        dateLong: "Saturday, March 13, 2027",
        time: MARCHES["freeze-new-york"].time,
        zone: "ET",
      },
      london: {
        name: MARCHES["uk-2027-04"].name,
        city: "London",
        dateLong: "Saturday 10th April, 2027",
        time: "12:00 PM - 3:00 PM",
        zone: "BST",
      },
      oslo: {
        name: "March to Freeze AI",
        city: "Oslo",
        dateLong: "Saturday, March 13, 2027",
        time: MARCHES["freeze-oslo"].time,
        zone: "Norway Time",
      },
      berlin: {
        name: "March to Freeze AI",
        city: "Berlin",
        dateLong: "Saturday, March 13, 2027",
        time: MARCHES["freeze-berlin"].time,
        zone: "Germany Time",
      },
      munich: {
        name: "March to Freeze AI",
        city: "Munich",
        dateLong: "Saturday, March 13, 2027",
        time: MARCHES["freeze-munich"].time,
        zone: "Germany Time",
      },
      canberra: {
        name: "March to Freeze AI",
        city: "Canberra",
        dateLong: "Saturday, March 13, 2027",
        time: MARCHES["freeze-canberra"].time,
        zone: "Sydney Time",
      },
    });
  });
});
