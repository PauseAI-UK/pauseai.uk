import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

describe("GET /signups at Safe AI Alliance US", () => {
  it("answers with the march's count, for a CDN to keep for a minute", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    let asked: string | null = null;
    server.use(
      http.get("https://public-api.luma.com/v1/events/get", ({ request }) => {
        asked = new URL(request.url).searchParams.get("event_id");
        return HttpResponse.json({ guest_counts: { approved: { guests: 310, tickets: 310 } } });
      }),
    );
    const res = await GET();
    expect(await res.json()).toEqual({ count: 310 });
    expect(asked).toBe("evt-bIbpR6iCtyjwORE");
    expect(res.headers.get("Cache-Control")).toBe("public, s-maxage=60, stale-while-revalidate=60");
  });

  it("answers null when Luma can't say", async () => {
    vi.stubEnv("LUMA_API_KEY", "");
    expect(await (await GET()).json()).toEqual({ count: null });
  });
});
