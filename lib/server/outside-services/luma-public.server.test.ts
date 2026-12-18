import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { inRun } from "@/lib/server/run-store.server";
import { lumaProblems } from "./luma-copy";
import { getEventGoing, getPublicEvent } from "./luma-public.server";

const EVENT = "https://api.lu.ma/event/get";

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
        return HttpResponse.json({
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
    server.use(http.get(EVENT, () => HttpResponse.json({ guest_count: 0 })));
    expect(await getEventGoing("evt-x")).toEqual({ count: 0, guests: [] });
  });

  it("returns null when Luma gives no count", async () => {
    server.use(http.get(EVENT, () => HttpResponse.json({ featured_guests: [] })));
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
    server.use(
      http.get(EVENT, () =>
        HttpResponse.json({
          event: {
            name: " March to Freeze AI 2027 ",
            start_at: "2026-11-20T18:00:00.000Z",
            end_at: "2026-11-20T21:00:00.000Z",
            timezone: "Europe/London",
          },
          guest_count: 1234,
        }),
      ),
    );
    const event = await getPublicEvent("evt-x");
    expect(event?.name).toBe("March to Freeze AI 2027");
    expect(event?.startAt).toBe("2026-11-20T18:00:00.000Z");
    expect(event?.endAt).toBe("2026-11-20T21:00:00.000Z");
    expect(event?.timeZone).toBe("Europe/London");
    expect(event?.going?.count).toBe(1234);
  });

  it("gives no time that isn't a moment, and no time zone the clocks don't know", async () => {
    server.use(
      http.get(EVENT, () =>
        HttpResponse.json({
          event: { start_at: "next Saturday", end_at: "2027-03-13T15:00:00Z", timezone: "Mars/Olympus" },
        }),
      ),
    );
    expect(await getPublicEvent("evt-x")).toEqual({
      name: null,
      startAt: null,
      endAt: "2027-03-13T15:00:00Z",
      timeZone: null,
      going: null,
    });
  });

  it("gives no name, no times, and no one going, where Luma gives none", async () => {
    server.use(http.get(EVENT, () => HttpResponse.json({ event: { name: "  ", start_at: "", end_at: 7 } })));
    const none = { name: null, startAt: null, endAt: null, timeZone: null, going: null };
    expect(await getPublicEvent("evt-x")).toEqual(none);
    server.use(http.get(EVENT, () => HttpResponse.json({ event: { name: 2027 } })));
    expect(await getPublicEvent("evt-x")).toEqual(none);
  });

  it("gives no times when Luma gives no event", async () => {
    server.use(http.get(EVENT, () => HttpResponse.json({ guest_count: 1 })));
    expect(await getPublicEvent("evt-x")).toEqual({
      name: null,
      startAt: null,
      endAt: null,
      timeZone: null,
      going: { count: 1, guests: [] },
    });
    server.use(http.get(EVENT, () => HttpResponse.json(null)));
    expect(await getPublicEvent("evt-x")).toEqual({
      name: null,
      startAt: null,
      endAt: null,
      timeZone: null,
      going: null,
    });
  });

  it("returns null when Luma errs", async () => {
    server.use(http.get(EVENT, () => new HttpResponse(null, { status: 500 })));
    expect(await getPublicEvent("evt-x")).toBeNull();
  });
});
