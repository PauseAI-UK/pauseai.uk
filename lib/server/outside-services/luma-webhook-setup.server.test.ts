import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { lumaWebhooks, makeLumaWebhook } from "./luma-webhook-setup.server";

describe("lumaWebhooks", () => {
  const WEBHOOKS = "https://public-api.luma.com/v1/webhooks/list";
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "key"));
  afterEach(() => vi.unstubAllEnvs());

  it("lists the calendar's webhooks, every page, with whether each is sending", async () => {
    const asked: (string | null)[] = [];
    const webhook = (url: string, status: string) => ({
      id: url,
      url,
      event_types: ["calendar.person.subscribed"],
      status,
      secret: "s",
      created_at: "2026-12-01T00:00:00.000Z",
    });
    server.use(
      http.get(WEBHOOKS, ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("pagination_cursor");
        asked.push(cursor);
        return cursor
          ? HttpResponse.json({ entries: [webhook("https://b", "paused")], has_more: false })
          : HttpResponse.json({ entries: [webhook("https://a", "active")], has_more: true, next_cursor: "c2" });
      }),
    );
    await expect(lumaWebhooks()).resolves.toEqual([
      { id: "https://a", url: "https://a", types: ["calendar.person.subscribed"], active: true, secret: "s" },
      { id: "https://b", url: "https://b", types: ["calendar.person.subscribed"], active: false, secret: "s" },
    ]);
    expect(asked).toEqual([null, "c2"]);
  });
});

describe("makeLumaWebhook", () => {
  beforeEach(() => vi.stubEnv("LUMA_API_KEY", "key"));
  afterEach(() => vi.unstubAllEnvs());

  it("asks Luma for a webhook to the address that sends the types, and gives it with the secret Luma made", async () => {
    let asked: unknown;
    server.use(
      http.post("https://public-api.luma.com/v2/webhooks/create", async ({ request }) => {
        asked = await request.json();
        return HttpResponse.json({
          id: "whend-1",
          url: "https://a/hook",
          event_types: ["calendar.person.subscribed"],
          status: "active",
          secret: "made",
          created_at: "2026-12-18T00:00:00.000Z",
        });
      }),
    );
    await expect(makeLumaWebhook("https://a/hook", ["calendar.person.subscribed"])).resolves.toEqual({
      id: "whend-1",
      url: "https://a/hook",
      types: ["calendar.person.subscribed"],
      active: true,
      secret: "made",
    });
    expect(asked).toEqual({ url: "https://a/hook", event_types: ["calendar.person.subscribed"] });
  });
});
