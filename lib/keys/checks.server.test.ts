import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { checkKey, keyCards } from "./checks.server";

const CALENDAR = "https://public-api.luma.com/v1/calendar/get";

afterEach(() => vi.unstubAllEnvs());

describe("checking a key", () => {
  it("asks Luma for the key's calendar, its name and page", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    let key: string | null = null;
    server.use(
      http.get(CALENDAR, ({ request }) => {
        key = request.headers.get("x-luma-api-key");
        return HttpResponse.json({ calendar: { name: "AI Treaty Now", url: "https://luma.com/aitreaty.now" } });
      }),
    );
    expect(await checkKey("luma")).toEqual({
      works: true,
      said: "AI Treaty Now",
      link: "https://luma.com/aitreaty.now",
      manage: "https://luma.com/calendar/manage/cal-1",
    });
    expect(key).toBe("k");
  });

  it("takes an answer without a calendar as one with no name", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(http.get(CALENDAR, () => HttpResponse.json({})));
    expect(await checkKey("luma")).toEqual({ works: true, said: "", link: "" });
  });

  it("says how Luma failed, as the answer", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(http.get(CALENDAR, () => HttpResponse.json({ message: "Invalid API key" }, { status: 401 })));
    expect(await checkKey("luma")).toEqual({ works: false, kind: "unauthorised" });
  });

  it("throws on a bug of ours, which isn't Luma failing", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    // JSON, but not an object: reading its calendar throws in our code.
    server.use(http.get(CALENDAR, () => HttpResponse.json(null)));
    await expect(checkKey("luma")).rejects.toThrow(TypeError);
  });

  it("asks nothing about a webhook's secret", async () => {
    expect(await checkKey("luma-webhook")).toBeUndefined();
  });
});

describeWithDatabase("the Keys page's cards", () => {
  useTestDatabase();

  it("are a card for each outside service, each key saying where it comes from, and the API key whether it works", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(
      http.get(CALENDAR, () =>
        HttpResponse.json({ calendar: { name: "PauseAI UK", url: "https://luma.com/pauseai" } }),
      ),
    );
    expect(await keyCards(PAUSEAI_UK_ORGANISATION)).toEqual([
      {
        outside: "luma",
        views: [
          {
            service: "luma",
            source: { from: "environment" },
            check: {
              works: true,
              said: "PauseAI UK",
              link: "https://luma.com/pauseai",
              manage: "https://luma.com/calendar/manage/cal-1",
            },
          },
          { service: "luma-webhook", source: { from: "none" } },
        ],
      },
    ]);
  });
});
