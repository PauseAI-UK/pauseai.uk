import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { forgetKeys } from "@/lib/server/organisation-keys.server";
import { checkKey, keyCards } from "./checks.server";

const CALENDAR = "https://public-api.luma.com/v1/calendar/get";

afterEach(() => {
  vi.unstubAllEnvs();
  forgetKeys();
});

describe("checking a key", () => {
  it("asks Luma for the key's calendar, its name and page", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    let key: string | null = null;
    server.use(
      http.get(CALENDAR, ({ request }) => {
        key = request.headers.get("x-luma-api-key");
        return HttpResponse.json({ calendar: { name: "Safe AI Alliance", url: "https://luma.com/safeaialliance" } });
      }),
    );
    expect(await checkKey("luma")).toEqual({
      works: true,
      said: "Safe AI Alliance",
      link: "https://luma.com/safeaialliance",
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

const POSTMARK = "https://api.postmarkapp.com";

/** Postmark's answers for a server: its streams, and each stream's webhooks, as `webhooks` lists them. */
function postmarkServes({
  broadcast = "Custom",
  webhooks,
}: {
  broadcast?: string | null;
  webhooks: Record<string, { Url: string; HttpAuth?: object | null; Triggers?: object }[]>;
}) {
  const streams = [{ ID: "outbound", MessageStreamType: "Transactional" }];
  if (broadcast) {
    streams.push({
      ID: "broadcast",
      MessageStreamType: "Broadcasts",
      SubscriptionManagementConfiguration: { UnsubscribeHandlingType: broadcast },
    } as (typeof streams)[number]);
  }
  server.use(
    http.get(`${POSTMARK}/server`, () =>
      HttpResponse.json({ Name: "marchtofreezeai.org website", ServerLink: "https://pm/s/2" }),
    ),
    http.get(`${POSTMARK}/message-streams`, () => HttpResponse.json({ MessageStreams: streams })),
    http.get(`${POSTMARK}/webhooks`, ({ request }) =>
      HttpResponse.json({ Webhooks: webhooks[new URL(request.url).searchParams.get("MessageStream")!] ?? [] }),
    ),
  );
}

const on = (...records: string[]) => Object.fromEntries(records.map((record) => [record, { Enabled: true }]));
const AUTH = { Username: "webhook", Password: "pw" };

describe("checking Postmark's server", () => {
  it("names the server the token is for, with its page", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "t");
    postmarkServes({ webhooks: {} });
    expect(await checkKey("postmark")).toEqual({
      works: true,
      said: "marchtofreezeai.org website",
      link: "https://pm/s/2",
    });
  });

  it("takes a server with no name or page as one with neither", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "t");
    server.use(http.get(`${POSTMARK}/server`, () => HttpResponse.json({})));
    expect(await checkKey("postmark")).toEqual({ works: true, said: "", link: "" });
  });

  it("says Postmark refused the token", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "t");
    server.use(
      http.get(`${POSTMARK}/server`, () =>
        HttpResponse.json({ ErrorCode: 10, Message: "Bad or missing Server API token" }, { status: 401 }),
      ),
    );
    expect(await checkKey("postmark")).toEqual({ works: false, kind: "unauthorised" });
  });

  it("asks nothing about the webhook's password", async () => {
    expect(await checkKey("postmark-webhook")).toBeUndefined();
  });
});

describeWithDatabase("the Keys page's cards", () => {
  useTestDatabase();
  // Seals the webhook's password the page makes.
  beforeEach(() => vi.stubEnv("ORG_KEYS_KEY", Buffer.alloc(32, 2).toString("base64")));

  it("are a card for each outside service, each key saying where it comes from, and the API key whether it works", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "t");
    vi.stubEnv("POSTMARK_WEBHOOK_USER", "webhook");
    vi.stubEnv("POSTMARK_WEBHOOK_PASSWORD", "pw");
    server.use(
      http.get(CALENDAR, () =>
        HttpResponse.json({ calendar: { name: "PauseAI UK", url: "https://luma.com/pauseai" } }),
      ),
    );
    const address = "https://pauseai.uk/api/postmark/bounce";
    postmarkServes({
      webhooks: {
        outbound: [{ Url: address, HttpAuth: AUTH, Triggers: on("Bounce", "SpamComplaint") }],
        broadcast: [{ Url: `${address}/`, HttpAuth: AUTH, Triggers: on("Bounce", "SpamComplaint", "Delivery") }],
      },
    });
    const ok = (check: string) => ({ check, problem: null, records: [] });
    expect(await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk")).toEqual([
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
            },
          },
          { service: "luma-webhook", source: { from: "none" } },
        ],
        setup: [],
        made: [],
      },
      {
        outside: "postmark",
        views: [
          {
            service: "postmark",
            source: { from: "environment" },
            check: { works: true, said: "marchtofreezeai.org website", link: "https://pm/s/2" },
          },
          { service: "postmark-webhook", source: { from: "environment" } },
        ],
        setup: ["outbound", "broadcast", "unsubscribes", "outbound-webhook", "broadcast-webhook"].map(ok),
        made: [{ service: "postmark-webhook", key: "webhook:pw" }],
      },
    ]);
  });

  it("make a webhook's password where there's none, and say what of Postmark's setup is missing", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "t");
    const address = "https://pauseai.uk/api/postmark/bounce";
    postmarkServes({
      broadcast: "None",
      webhooks: {
        // At the address, but with another password, and another webhook elsewhere.
        outbound: [
          { Url: address, HttpAuth: { Username: "webhook", Password: "old" }, Triggers: on("Bounce") },
          { Url: "https://example.org/hook", HttpAuth: null },
        ],
        // At the address, with no auth Postmark names, sending bounces alone.
        broadcast: [{ Url: address, Triggers: on("Bounce") }],
      },
    });
    const [, postmark] = await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(postmark.made).toEqual([{ service: "postmark-webhook", key: expect.stringMatching(/^postmark:.{20,}$/) }]);
    expect(postmark.views[1].source).toMatchObject({ from: "pasted", by: "admin@pauseai.uk" });
    expect(postmark.setup).toEqual([
      { check: "outbound", problem: null, records: [] },
      { check: "broadcast", problem: null, records: [] },
      { check: "unsubscribes", problem: "not-custom", records: [] },
      { check: "outbound-webhook", problem: "password", records: [] },
      { check: "broadcast-webhook", problem: "password", records: [] },
    ]);
  });

  it("say which records a webhook with the right password doesn't send, and a server with no broadcast stream", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "t");
    vi.stubEnv("POSTMARK_WEBHOOK_USER", "webhook");
    vi.stubEnv("POSTMARK_WEBHOOK_PASSWORD", "pw");
    postmarkServes({
      broadcast: null,
      webhooks: {
        outbound: [{ Url: "https://pauseai.uk/api/postmark/bounce", HttpAuth: AUTH, Triggers: on("Bounce") }],
      },
    });
    const [, postmark] = await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(postmark.setup).toEqual([
      { check: "outbound", problem: null, records: [] },
      { check: "broadcast", problem: "none", records: [] },
      { check: "unsubscribes", problem: "none", records: [] },
      { check: "outbound-webhook", problem: "records", records: ["SpamComplaint"] },
      { check: "broadcast-webhook", problem: "none", records: [] },
    ]);
  });

  it("check nothing of a service's setup whose main key doesn't work", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "");
    const [, postmark] = await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(postmark.views[0]).toEqual({ service: "postmark", source: { from: "none" } });
    expect(postmark.setup).toEqual([]);
  });
});
