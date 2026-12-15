import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { marchGuests, marchSignupCount } from "./march.server";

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
    expect(await marchSignupCount("treaty-2027-02")).toBe(310);
    expect(asked).toEqual({ event: "evt-bIbpR6iCtyjwORE", key: "key-for-ai-treaty-now" });
  });
});

describe("marchGuests", () => {
  it.each([
    ["uk-2027-04", "evt-KUmBRhl5Kha9DKj"],
    ["uk-2026-11", "evt-1HKCXSHaJqGO3Bg"],
    ["treaty-2027-02", "evt-bIbpR6iCtyjwORE"],
  ] as const)("gives the guests Luma features for %s's own event", async (id, event) => {
    let asked: string | null = null;
    server.use(
      http.get("https://api.lu.ma/event/get", ({ request }) => {
        asked = new URL(request.url).searchParams.get("event_api_id");
        return HttpResponse.json({ guest_count: 1, featured_guests: [{ name: "Jane Fixture", avatar_url: null }] });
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
