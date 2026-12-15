import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { currentOrganisation } from "@/lib/server/organisation.server";
import {
  getMarchGuests,
  getMarchSignupCount,
  getNovemberMarchGuests,
  getNovemberMarchSignupCount,
  getTreatyMarchGuests,
  getTreatyMarchSignupCount,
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

describe("getMarchSignupCount", () => {
  it.each(["production", "deploy-preview"])("counts the march's own event's guests on %s", async (context) => {
    vi.stubEnv("DEPLOY_CONTEXT", context);
    const asked = {};
    countOf(42, asked);
    expect(await getMarchSignupCount()).toBe(42);
    expect(asked).toEqual({ event: "evt-KUmBRhl5Kha9DKj", key: "key-for-pauseai-uk" });
  });
});

describe("getMarchGuests", () => {
  it("gives the guests Luma features for the march's own event", async () => {
    let asked: string | null = null;
    server.use(
      http.get("https://api.lu.ma/event/get", ({ request }) => {
        asked = new URL(request.url).searchParams.get("event_api_id");
        return HttpResponse.json({ guest_count: 1, featured_guests: [{ name: "Jane Fixture", avatar_url: null }] });
      }),
    );
    expect(await getMarchGuests()).toEqual([{ name: "Jane Fixture", avatar: null }]);
    expect(asked).toBe("evt-KUmBRhl5Kha9DKj");
  });

  it("gives none when Luma can't say", async () => {
    server.use(http.get("https://api.lu.ma/event/get", () => new HttpResponse(null, { status: 500 })));
    expect(await getMarchGuests()).toEqual([]);
  });
});

describe("the November 2026 march", () => {
  it("counts its own event's guests", async () => {
    const asked = {};
    countOf(1113, asked);
    expect(await getNovemberMarchSignupCount()).toBe(1113);
    expect(asked).toEqual({ event: "evt-1HKCXSHaJqGO3Bg", key: "key-for-pauseai-uk" });
  });

  it("gives the guests Luma features for its own event", async () => {
    let asked: string | null = null;
    server.use(
      http.get("https://api.lu.ma/event/get", ({ request }) => {
        asked = new URL(request.url).searchParams.get("event_api_id");
        return HttpResponse.json({ guest_count: 1, featured_guests: [{ name: "Jane Fixture", avatar_url: null }] });
      }),
    );
    expect(await getNovemberMarchGuests()).toEqual([{ name: "Jane Fixture", avatar: null }]);
    expect(asked).toBe("evt-1HKCXSHaJqGO3Bg");
  });
});

describe("the March for an AI Treaty", () => {
  it("counts its own event's guests, with AI Treaty Now's key", async () => {
    const asked = {};
    countOf(310, asked);
    expect(await getTreatyMarchSignupCount()).toBe(310);
    expect(asked).toEqual({ event: "evt-bIbpR6iCtyjwORE", key: "key-for-ai-treaty-now" });
  });

  it("gives the guests Luma features for its own event", async () => {
    let asked: string | null = null;
    server.use(
      http.get("https://api.lu.ma/event/get", ({ request }) => {
        asked = new URL(request.url).searchParams.get("event_api_id");
        return HttpResponse.json({ guest_count: 1, featured_guests: [{ name: "Jane Fixture", avatar_url: null }] });
      }),
    );
    expect(await getTreatyMarchGuests()).toEqual([{ name: "Jane Fixture", avatar: null }]);
    expect(asked).toBe("evt-bIbpR6iCtyjwORE");
  });
});
