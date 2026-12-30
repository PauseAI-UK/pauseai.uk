import { describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { lumaEventPage } from "@/tests/luma-answers";
import { pausefest } from "@/lib/content/pauseai-uk/pausefest";
import { getPauseFestLive } from "./pausefest.server";

const EVENT = "https://api.lu.ma/event/get";
const events = pausefest.days.flatMap((day) => day.events);

describe("getPauseFestLive", () => {
  it("gives every event's times and who's going, by its Luma ID, but not the guests of one that hides them", async () => {
    const live = await getPauseFestLive();
    expect(Object.keys(live)).toEqual(events.map((event) => event.lumaId));
    const shown = events.find((event) => !event.hideGuests)!;
    const hidden = events.find((event) => event.hideGuests)!;
    expect(live[shown.lumaId]).toEqual({ time: "6–9pm", going: expect.objectContaining({ count: 1234 }) });
    expect(live[hidden.lumaId]).toEqual({ time: "6–9pm", going: null });
  });

  it("gives no time when Luma gives an end that isn't a moment", async () => {
    const shown = events.find((event) => !event.hideGuests)!;
    server.use(http.get(EVENT, () => lumaEventPage({ guest_count: 1 }, { end_at: "later" })));
    expect((await getPauseFestLive())[shown.lumaId]).toEqual({ time: null, going: { count: 1, guests: [] } });
  });

  it("gives nothing when Luma errs", async () => {
    server.use(http.get(EVENT, () => new HttpResponse(null, { status: 500 })));
    expect((await getPauseFestLive())[events[0].lumaId]).toEqual({ time: null, going: null });
  });
});
