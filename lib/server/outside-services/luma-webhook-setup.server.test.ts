import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { lumaWebhooks } from "./luma-webhook-setup.server";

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
      { url: "https://a", types: ["calendar.person.subscribed"], active: true, secret: "s" },
      { url: "https://b", types: ["calendar.person.subscribed"], active: false, secret: "s" },
    ]);
    expect(asked).toEqual([null, "c2"]);
  });
});
