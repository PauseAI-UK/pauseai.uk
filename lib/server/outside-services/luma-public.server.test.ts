import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { inRun } from "@/lib/server/run-store.server";
import { lumaProblems } from "./luma-copy";
import { getEventGoing, getPublicEvent } from "./luma-public.server";

const EVENT = "https://api.lu.ma/event/get";

/** An event's page's data, but for what `more` and its event's `changes` say: an evening in London, with no one going. */
const page = (more: object = {}, changes: object = {}) =>
  HttpResponse.json({
    event: {
      name: "Example",
      start_at: "2026-11-20T18:00:00.000Z",
      end_at: "2026-11-20T21:00:00.000Z",
      timezone: "Europe/London",
      ...changes,
    },
    guest_count: 0,
    featured_guests: [],
    ...more,
  });

describe("getEventGoing", () => {
  it("counts who's going and names the guests Luma features, leaving out a photo next/image can't show and a guest with no name", async () => {
    expect(await getEventGoing("evt-x")).toEqual({
      count: 1234,
      guests: [
        { name: "Jane Fixture", avatar: null },
        { name: "Sam Fixture", avatar: null },
      ],
    });
  });

  it("asks for the event by its ID, and keeps a photo from Luma's CDN", async () => {
    let request: Request | undefined;
    server.use(
      http.get(EVENT, ({ request: r }) => {
        request = r;
        return page({
          guest_count: 2,
          featured_guests: [{ name: "Jane Fixture", avatar_url: "https://images.lumacdn.com/avatars/jane.jpg" }],
        });
      }),
    );
    expect(await getEventGoing("evt-x")).toEqual({
      count: 2,
      guests: [{ name: "Jane Fixture", avatar: "https://images.lumacdn.com/avatars/jane.jpg" }],
    });
    expect(new URL(request!.url).searchParams.get("event_api_id")).toBe("evt-x");
  });

  it("names no one when Luma features no one", async () => {
    server.use(http.get(EVENT, () => page()));
    expect(await getEventGoing("evt-x")).toEqual({ count: 0, guests: [] });
  });

  it("returns null when Luma gives no count", async () => {
    server.use(http.get(EVENT, () => page({ guest_count: null })));
    expect(await getEventGoing("evt-x")).toBeNull();
  });

  it("returns null when Luma errs, and reports it", async () => {
    for (const status of [404, 500]) {
      server.use(http.get(EVENT, () => new HttpResponse(null, { status })));
      expect(
        await inRun(async (run) => ({
          going: await getEventGoing("evt-x"),
          reported: run.problems.map((problem) => problem.code),
        })),
      ).toEqual({ going: null, reported: [lumaProblems.lumaGuestsDown().code] });
    }
  });

  it("returns null when the request throws", async () => {
    server.use(http.get(EVENT, () => HttpResponse.error()));
    expect(await getEventGoing("evt-x")).toBeNull();
  });
});

describe("getPublicEvent", () => {
  it("gives what the event is called, when it starts and ends, and who's going", async () => {
    server.use(http.get(EVENT, () => page({ guest_count: 1234 }, { name: " March to Freeze AI 2027 " })));
    expect(await getPublicEvent("evt-x")).toEqual({
      name: "March to Freeze AI 2027",
      startAt: "2026-11-20T18:00:00.000Z",
      endAt: "2026-11-20T21:00:00.000Z",
      timeZone: "Europe/London",
      going: { count: 1234, guests: [] },
    });
  });

  it("gives no name that's blank, no time that isn't a moment, and no time zone the clocks don't know", async () => {
    const changes = { name: "  ", start_at: "next Saturday", end_at: "2027-03-13T15:00:00Z", timezone: "Mars/Olympus" };
    server.use(http.get(EVENT, () => page({ guest_count: undefined }, changes)));
    expect(await getPublicEvent("evt-x")).toEqual({
      name: null,
      startAt: null,
      endAt: "2027-03-13T15:00:00Z",
      timeZone: null,
      going: null,
    });
  });

  it("returns null when Luma leaves out or renames what the site reads", async () => {
    server.use(http.get(EVENT, () => page({}, { start_at: undefined })));
    expect(await getPublicEvent("evt-x")).toBeNull();
  });

  it("returns null when Luma errs", async () => {
    server.use(http.get(EVENT, () => new HttpResponse(null, { status: 500 })));
    expect(await getPublicEvent("evt-x")).toBeNull();
  });
});
