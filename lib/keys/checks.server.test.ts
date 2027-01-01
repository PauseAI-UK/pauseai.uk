import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { forgetKeys, keySource } from "@/lib/server/organisation-keys.server";
import { luma } from "@/lib/server/outside-services/luma-api.server";
import { checkKey, keyCards, setUpKey } from "./checks.server";
import { managerLink } from "@/lib/server/outside-services/whatsapp.server";

const CALENDAR = "https://public-api.luma.com/v1/calendars/get";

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
        return HttpResponse.json({ name: "March to Freeze AI", url: "https://luma.com/marchtofreezeai" });
      }),
    );
    expect(await checkKey("luma")).toEqual({
      works: true,
      said: "March to Freeze AI",
      link: "https://luma.com/marchtofreezeai",
    });
    expect(key).toBe("k");
  });

  it("takes an answer that doesn't say whose calendar it is as Luma failing", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(http.get(CALENDAR, () => HttpResponse.json({})));
    expect(await checkKey("luma")).toEqual({ works: false, kind: "unreadable" });
  });

  it("says how Luma failed, as the answer", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    server.use(http.get(CALENDAR, () => HttpResponse.json({ message: "Invalid API key" }, { status: 401 })));
    expect(await checkKey("luma")).toEqual({ works: false, kind: "unauthorised" });
  });

  it("throws on a bug of ours, which isn't Luma failing", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    vi.spyOn(luma, "json").mockRejectedValueOnce(new TypeError("Ours"));
    server.use(http.get(CALENDAR, () => HttpResponse.json({ name: "", url: "" })));
    await expect(checkKey("luma")).rejects.toThrow(TypeError);
  });

  it("asks nothing about a webhook's secret", async () => {
    expect(await checkKey("luma-webhook")).toBeUndefined();
  });

  it("asks WhatsApp for our number with the token and the account ID beside it, written the country's way", async () => {
    vi.stubEnv("WHATSAPP_TOKEN", "w");
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "a-1");
    const auth = whatsAppServes();
    expect(await checkKey("whatsapp")).toEqual({ works: true, said: "07700 900000", link: managerLink("a-1") });
    expect(auth()).toBe("Bearer w");
  });

  it("takes WhatsApp's token without an account ID beside it as refused, and asks nothing with the account ID alone", async () => {
    vi.stubEnv("WHATSAPP_TOKEN", "w");
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "");
    expect(await checkKey("whatsapp")).toEqual({ works: false, kind: "unauthorised" });
    expect(await checkKey("whatsapp-account")).toBeUndefined();
  });
});

/** WhatsApp answering for account a-1, whose number is 07700 900000; the authorisation it was last asked with. */
function whatsAppServes(): () => string | null {
  let auth: string | null = null;
  server.use(
    http.get(/graph\.facebook\.com\/[^/]+\/a-1\/phone_numbers$/, ({ request }) => {
      auth = request.headers.get("authorization");
      return HttpResponse.json({ data: [{ id: "p-1", display_phone_number: "+44 7700 900000" }] });
    }),
    http.get(/graph\.facebook\.com\/[^/]+\/p-1$/, () =>
      HttpResponse.json({ id: "p-1", whatsapp_business_manager_messaging_limit: "TIER_1K" }),
    ),
  );
  return () => auth;
}

/** A webhook as Luma lists it. */
type LumaWebhook = { id: string; url: string; event_types: string[]; status: string; secret: string };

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

/** A stream as Postmark lists it, whose unsubscribes `unsubscribes` handles. */
const stream = (ID: string, MessageStreamType: string, unsubscribes: string) => ({
  ID,
  MessageStreamType,
  SubscriptionManagementConfiguration: { UnsubscribeHandlingType: unsubscribes },
});

/** Postmark's answers for a server: its streams, and each stream's webhooks, as `webhooks` lists them. */
function postmarkServes({
  broadcast = "Custom",
  webhooks,
}: {
  broadcast?: string | null;
  webhooks: Record<string, { Url: string; HttpAuth?: object | null; Triggers: object }[]>;
}) {
  const streams = [stream("outbound", "Transactional", "None")];
  if (broadcast) {
    streams.push(stream("broadcast", "Broadcasts", broadcast));
  }
  server.use(
    http.get(`${POSTMARK}/server`, () =>
      HttpResponse.json({ Name: `${ALLIANCE_HOST} website`, ServerLink: "https://pm/s/2" }),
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
      said: `${ALLIANCE_HOST} website`,
      link: "https://pm/s/2",
    });
  });

  it("takes an answer that doesn't say which server it is as Postmark failing", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "t");
    server.use(http.get(`${POSTMARK}/server`, () => HttpResponse.json({})));
    expect(await checkKey("postmark")).toEqual({ works: false, kind: "unreadable" });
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
    vi.stubEnv("WHATSAPP_TOKEN", "w");
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "a-1");
    whatsAppServes();
    server.use(http.get(CALENDAR, () => HttpResponse.json({ name: "PauseAI UK", url: "https://luma.com/pauseai" })));
    lumaServes([]);
    const address = "https://pauseai.uk/api/postmark/bounce";
    postmarkServes({
      webhooks: {
        outbound: [{ Url: address, HttpAuth: AUTH, Triggers: on("Bounce", "SpamComplaint") }],
        broadcast: [{ Url: `${address}/`, HttpAuth: AUTH, Triggers: on("Bounce", "SpamComplaint", "Delivery") }],
      },
    });
    const ok = (check: string) => ({ check, problem: null, records: [], setUp: null });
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
        setup: [{ check: "luma-webhook", problem: "none", records: [], setUp: "luma-webhook" }],
        made: [],
      },
      {
        outside: "postmark",
        views: [
          {
            service: "postmark",
            source: { from: "environment" },
            check: { works: true, said: `${ALLIANCE_HOST} website`, link: "https://pm/s/2" },
          },
          { service: "postmark-webhook", source: { from: "environment" } },
        ],
        setup: ["outbound", "broadcast", "unsubscribes", "outbound-webhook", "broadcast-webhook"].map(ok),
        made: [{ service: "postmark-webhook", key: "webhook:pw" }],
      },
      // Its texts go by WhatsApp, which has nothing set up on its side to check.
      {
        outside: "whatsapp",
        views: [
          {
            service: "whatsapp",
            source: { from: "environment" },
            check: { works: true, said: "07700 900000", link: managerLink("a-1") },
          },
          { service: "whatsapp-account", source: { from: "environment" } },
        ],
        setup: [],
        made: [],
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
          { Url: "https://example.org/hook", HttpAuth: null, Triggers: {} },
        ],
        // At the address, with no auth Postmark names, sending bounces alone.
        broadcast: [{ Url: address, Triggers: on("Bounce") }],
      },
    });
    const [, postmark] = await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(postmark.made).toEqual([{ service: "postmark-webhook", key: expect.stringMatching(/^postmark:.{20,}$/) }]);
    expect(postmark.views[1].source).toMatchObject({ from: "pasted", by: "admin@pauseai.uk" });
    expect(postmark.setup).toEqual([
      { check: "outbound", problem: null, records: [], setUp: null },
      { check: "broadcast", problem: null, records: [], setUp: null },
      { check: "unsubscribes", problem: "not-custom", records: [], setUp: null },
      { check: "outbound-webhook", problem: "password", records: [], setUp: null },
      { check: "broadcast-webhook", problem: "password", records: [], setUp: null },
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
      { check: "outbound", problem: null, records: [], setUp: null },
      { check: "broadcast", problem: "none", records: [], setUp: null },
      { check: "unsubscribes", problem: "none", records: [], setUp: null },
      { check: "outbound-webhook", problem: "records", records: ["SpamComplaint"], setUp: null },
      { check: "broadcast-webhook", problem: "none", records: [], setUp: null },
    ]);
  });

  /** Luma's setup at PauseAI UK, its key working, its webhook secret `secret`, and the calendar's webhooks `webhooks`. */
  async function lumaSetup(secret: string, webhooks: Partial<LumaWebhook>[]) {
    forgetKeys();
    vi.stubEnv("LUMA_API_KEY", "k");
    vi.stubEnv("LUMA_WEBHOOK_SECRET", secret);
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "");
    server.use(http.get(CALENDAR, () => HttpResponse.json({ name: "PauseAI UK", url: "" })));
    lumaServes(webhooks);
    const [luma] = await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    return luma.setup;
  }

  const ADDRESS = "https://pauseai.uk/api/luma/webhook";
  const BOTH = ["calendar.person.subscribed", "calendar.person.unsubscribed"];

  it("say Luma's webhook is set up, sending every type, at the address with or without a slash", async () => {
    expect(await lumaSetup("s", [{ url: `${ADDRESS}/`, secret: "s", event_types: ["*"] }])).toEqual([
      { check: "luma-webhook", problem: null, records: [], setUp: null },
    ]);
    expect(await lumaSetup("s", [{ url: ADDRESS, secret: "s", event_types: BOTH }])).toEqual([
      { check: "luma-webhook", problem: null, records: [], setUp: null },
    ]);
  });

  it("say Luma's calendar has no webhook to the address, though it has one elsewhere", async () => {
    expect(await lumaSetup("s", [{ url: "https://example.org/hook", secret: "s" }])).toEqual([
      { check: "luma-webhook", problem: "none", records: [], setUp: "luma-webhook" },
    ]);
  });

  it("say Luma's webhook signs with another secret than the one kept here, or one where none is", async () => {
    expect(await lumaSetup("s", [{ url: ADDRESS, secret: "old" }])).toEqual([
      { check: "luma-webhook", problem: "secret", records: [], setUp: "luma-webhook" },
    ]);
    expect(await lumaSetup("", [{ url: ADDRESS, secret: "old" }])).toEqual([
      { check: "luma-webhook", problem: "secret", records: [], setUp: "luma-webhook" },
    ]);
  });

  it("say Luma's webhook is paused, where every one with the secret is, which an admin turns back on", async () => {
    expect(await lumaSetup("s", [{ url: ADDRESS, secret: "s", status: "paused" }])).toEqual([
      { check: "luma-webhook", problem: "paused", records: [], setUp: null },
    ]);
  });

  it("say which types Luma's sending webhooks don't send, between them", async () => {
    expect(
      await lumaSetup("s", [
        { url: ADDRESS, secret: "s", event_types: ["calendar.person.subscribed"] },
        { url: ADDRESS, secret: "s", event_types: ["calendar.person.unsubscribed"], status: "paused" },
        { url: ADDRESS, secret: "s", event_types: ["event.created"] },
      ]),
    ).toEqual([{ check: "luma-webhook", problem: "records", records: ["calendar.person.unsubscribed"], setUp: null }]);
  });

  /** The webhook secret the table keeps, which every other test reads from the environment it stubs (tests/vitest.setup.node.ts). */
  async function keptSecret() {
    const keys = await vi.importActual<typeof import("@/lib/server/organisation-keys.server")>(
      "@/lib/server/organisation-keys.server",
    );
    return keys.organisationKey("luma-webhook");
  }

  /** Luma's answer to making a webhook, signing with `secret`, noting what it was asked to make in `asked`. */
  function lumaMakes(secret: string, asked: unknown[]) {
    server.use(
      http.post("https://public-api.luma.com/v2/webhooks/create", async ({ request }) => {
        const body = (await request.json()) as { url: string; event_types: string[] };
        asked.push(body);
        return HttpResponse.json({
          id: "wh-new",
          status: "active",
          secret,
          created_at: "2026-12-18T00:00:00Z",
          ...body,
        });
      }),
    );
  }

  it("set up Luma's webhook where the calendar has none to the address: make one that sends the types the site handles, and keep its secret", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    const asked: unknown[] = [];
    lumaServes([{ url: "https://example.org/hook", secret: "theirs" }]);
    lumaMakes("made-secret", asked);
    await setUpKey("luma-webhook", PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(asked).toEqual([
      { url: ADDRESS, event_types: ["calendar.person.unsubscribed", "calendar.person.subscribed"] },
    ]);
    expect(await keptSecret()).toBe("made-secret");
    expect(await keySource("luma-webhook")).toMatchObject({ from: "pasted", by: "admin@pauseai.uk" });
  });

  it("set up Luma's webhook where the calendar has one to the address: keep its secret, a sending one's before a paused one's, and make none", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    const asked: unknown[] = [];
    lumaMakes("made-secret", asked);
    lumaServes([
      { url: ADDRESS, secret: "paused-secret", status: "paused" },
      { url: `${ADDRESS}/`, secret: "sending-secret" },
    ]);
    await setUpKey("luma-webhook", PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(await keptSecret()).toBe("sending-secret");
    lumaServes([{ url: ADDRESS, secret: "paused-secret", status: "paused" }]);
    await setUpKey("luma-webhook", PAUSEAI_UK_ORGANISATION, "jo@pauseai.uk");
    expect(await keptSecret()).toBe("paused-secret");
    expect(await keySource("luma-webhook")).toMatchObject({ by: "jo@pauseai.uk" });
    expect(asked).toEqual([]);
  });

  it("keep nothing where the webhook's secret is the one kept already", async () => {
    vi.stubEnv("LUMA_API_KEY", "k");
    vi.stubEnv("LUMA_WEBHOOK_SECRET", "s");
    lumaServes([{ url: ADDRESS, secret: "s" }]);
    await setUpKey("luma-webhook", PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(await keySource("luma-webhook")).toEqual({ from: "environment" });
  });

  it("set up no key that comes another way", async () => {
    await expect(setUpKey("luma", PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk")).rejects.toThrow(
      "The site sets up no key to luma",
    );
  });

  it("check nothing of a service's setup whose main key doesn't work", async () => {
    vi.stubEnv("POSTMARK_SERVER_TOKEN", "");
    const [, postmark] = await keyCards(PAUSEAI_UK_ORGANISATION, "admin@pauseai.uk");
    expect(postmark.views[0]).toEqual({ service: "postmark", source: { from: "none" } });
    expect(postmark.setup).toEqual([]);
  });
});
