import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

describe("GET /signups at March to Freeze AI", () => {
  it("answers with how many are going to the march in every city, for a CDN to keep for a minute", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    const asked: (string | null)[] = [];
    server.use(
      http.get("https://public-api.luma.com/v1/events/get", ({ request }) => {
        const event = new URL(request.url).searchParams.get("event_id");
        asked.push(event);
        const guests = event === "evt-KUmBRhl5Kha9DKj" ? 1234 : 310;
        return HttpResponse.json({ guest_counts: { approved: { guests, tickets: guests } } });
      }),
    );
    const res = await GET();
    expect(await res.json()).toEqual({ count: 3094 });
    expect(asked.toSorted()).toEqual([
      "evt-ADJ9BD4zE6hpLZs",
      "evt-HZj5wbZc1USncJM",
      "evt-KUmBRhl5Kha9DKj",
      "evt-VRrJvQJGZCmR2lx",
      "evt-WDA6t60FDVsOmMy",
      "evt-bIbpR6iCtyjwORE",
      "evt-jxwXfhyXDORjgnA",
    ]);
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=60, stale-while-revalidate=60");
  });

  it("answers null when Luma can't say", async () => {
    vi.stubEnv("LUMA_API_KEY", "");
    expect(await (await GET()).json()).toEqual({ count: null });
  });
});
