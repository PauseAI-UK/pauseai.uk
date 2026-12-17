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

/** A webhook as Luma lists it. */
type LumaWebhook = { url: string; event_types: string[]; status: string; secret: string };

/** Luma's answer for the calendar's webhooks: `webhooks`, each active and sending both types the site handles unless it says. */
function lumaServes(webhooks: Partial<LumaWebhook>[]) {
  const entries = webhooks.map((webhook) => ({
    id: "wh",
    url: "",
    event_types: ["calendar.person.subscribed", "calendar.person.unsubscribed"],
    status: "active",
    secret: "",
    created_at: "2026-12-01T00:00:00.000Z",
    ...webhook,
  }));
  server.use(
    http.get("https://public-api.luma.com/v1/webhooks/list", () => HttpResponse.json({ entries, has_more: false })),
  );
}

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
    lumaServes([]);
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
        setup: [{ check: "luma-webhook", problem: "none", records: [] }],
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

  /** Luma's setup at PauseAI UK, its key working, its webhook secret `secret`, and the calendar's webhooks `webhooks`. */
  async function lumaSetup(secret: string, webhooks: Partial<LumaWebhook>[]) {
    forgetKeys();
    vi.stubEnv("LUMA_API_KEY", "k");
    vi.stubEnv("LUMA_WEBHOOK_SECRET", secret);
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "");
    server.use(http.get(CALENDAR, () => HttpResponse.json({ calendar: { name: "PauseAI UK", url: "" } })));
    lumaServes(webhooks);
    const [luma] = await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    return luma.setup;
  }

  const ADDRESS = "https://pauseai.uk/api/luma/webhook";
  const BOTH = ["calendar.person.subscribed", "calendar.person.unsubscribed"];

  it("say Luma's webhook is set up, sending every type, at the address with or without a slash", async () => {
    expect(await lumaSetup("s", [{ url: `${ADDRESS}/`, secret: "s", event_types: ["*"] }])).toEqual([
      { check: "luma-webhook", problem: null, records: [] },
    ]);
    expect(await lumaSetup("s", [{ url: ADDRESS, secret: "s", event_types: BOTH }])).toEqual([
      { check: "luma-webhook", problem: null, records: [] },
    ]);
  });

  it("say Luma's calendar has no webhook to the address, though it has one elsewhere", async () => {
    expect(await lumaSetup("s", [{ url: "https://example.org/hook", secret: "s" }])).toEqual([
      { check: "luma-webhook", problem: "none", records: [] },
    ]);
  });

  it("say Luma's webhook signs with another secret than the one set here, or one where none is", async () => {
    expect(await lumaSetup("s", [{ url: ADDRESS, secret: "old" }])).toEqual([
      { check: "luma-webhook", problem: "secret", records: [] },
    ]);
    expect(await lumaSetup("", [{ url: ADDRESS, secret: "old" }])).toEqual([
      { check: "luma-webhook", problem: "secret", records: [] },
    ]);
  });

  it("say Luma's webhook is paused, where every one with the secret is", async () => {
    expect(await lumaSetup("s", [{ url: ADDRESS, secret: "s", status: "paused" }])).toEqual([
      { check: "luma-webhook", problem: "paused", records: [] },
    ]);
  });

  it("say which types Luma's sending webhooks don't send, between them", async () => {
    expect(
      await lumaSetup("s", [
        { url: ADDRESS, secret: "s", event_types: ["calendar.person.subscribed"] },
        { url: ADDRESS, secret: "s", event_types: ["calendar.person.unsubscribed"], status: "paused" },
        { url: ADDRESS, secret: "s", event_types: ["event.created"] },
      ]),
    ).toEqual([{ check: "luma-webhook", problem: "records", records: ["calendar.person.unsubscribed"] }]);
  });

  it("check nothing of a service's setup whose main key doesn't work", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "");
    const [, postmark] = await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(postmark.views[0]).toEqual({ service: "postmark", source: { from: "none" } });
    expect(postmark.setup).toEqual([]);
  });
});
