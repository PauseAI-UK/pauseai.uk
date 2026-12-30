import { ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { noFake } from "@/lib/server/fixtures/fakes/none";
import type { Fake } from "@/lib/server/fixtures/fake";
import {
  againAfter,
  type KeyFrom,
  LEAST_TRY_MS,
  methodOf,
  OutsideBinding,
  QUICK_MS,
  REDIRECTS,
  sleep,
  WAITS,
  waiting,
} from "./outside-binding.server";
import { type FailureKind, OutsideFailure } from "./outside-failure.server";
import { OUTSIDE_TIMEOUT_MS } from "./outside-fetch.server";
import { within } from "./deadlines.server";

const { organisationKey } = vi.hoisted(() => ({ organisationKey: vi.fn() }));
vi.mock("@/lib/server/organisation-keys.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/organisation-keys.server")>()),
  organisationKey,
}));

/** A binding of a made-up service's, as Photon, whose key is where `keyFrom` says. */
class MadeUp extends OutsideBinding {
  readonly service = "photon";
  readonly hosts = ["made-up.example"];
  constructor(
    readonly keyFrom: KeyFrom,
    readonly fake: Fake = noFake,
  ) {
    super();
  }
}

const URL = "https://made-up.example/thing";
const bare = new MadeUp(null);

// The setup skips the waits (tests/vitest.setup.node.ts), which these tests watch, on fake timers.
beforeEach(() => {
  waiting.for = sleep;
});

afterEach(() => {
  organisationKey.mockReset();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("a binding's key", () => {
  it("is none for a binding that takes none, or whose caller hands it in", async () => {
    expect(await bare.keyIfAny()).toBeNull();
    expect(await new MadeUp({ handedIn: "with each call" }).keyIfAny()).toBeNull();
    expect(await bare.key().catch((error: unknown) => error)).toMatchObject({
      kind: "unauthorised",
      message: "Photon's key is not set",
    });
  });

  it("is the environment's setting, none where it's empty, and named when it's needed", async () => {
    expect(await new MadeUp({ setting: "MADE_UP_KEY", read: () => "k" }).key()).toBe("k");
    const unset = new MadeUp({ setting: "MADE_UP_KEY", read: () => "" });
    expect(await unset.keyIfAny()).toBeNull();
    expect(await unset.key().catch((error: unknown) => error)).toMatchObject({
      service: "photon",
      kind: "unauthorised",
      message: "MADE_UP_KEY is not set",
    });
  });

  it("is the organisation's, none where it has none", async () => {
    const organisation = new MadeUp({ organisation: "luma" });
    organisationKey.mockResolvedValueOnce("k");
    expect(await organisation.key()).toBe("k");
    expect(organisationKey).toHaveBeenCalledWith("luma");
    organisationKey.mockResolvedValueOnce(undefined);
    expect(await organisation.keyIfAny()).toBeNull();
  });

  it("fails as the service's, unauthorised, when the organisation's can't be read", async () => {
    const unread = new Error("ORG_KEYS_KEY can't decrypt it");
    organisationKey.mockRejectedValueOnce(unread);
    const failed = await new MadeUp({ organisation: "luma" }).keyIfAny().catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(OutsideFailure);
    expect(failed).toMatchObject({ kind: "unauthorised", message: "Photon's key couldn't be read", cause: unread });
  });
});

describe("ask", () => {
  it("gives an answer that's ok", async () => {
    server.use(http.get(URL, () => HttpResponse.json({ found: true })));
    expect(await bare.json(await bare.ask(URL), z.object({ found: z.boolean() }))).toEqual({ found: true });
  });

  it("throws for one that isn't, saying what was asked only where told", async () => {
    server.use(http.get(URL, () => new HttpResponse(null, { status: 400, headers: { "retry-after": "7" } })));
    expect(await bare.ask(URL).catch((error: unknown) => error)).toMatchObject({
      service: "photon",
      kind: "refused",
      status: 400,
      retryAfter: 7,
      message: "Photon answered 400",
    });
    expect(await bare.ask(URL, { asked: "/thing" }).catch((error: unknown) => error)).toMatchObject({
      message: "Photon answered 400 for /thing",
    });
  });

  it("gives a status the caller names as an answer", async () => {
    server.use(http.get(URL, () => new HttpResponse(null, { status: 404 })));
    expect((await bare.ask(URL, { answers: [404] })).status).toBe(404);
    expect(await bare.ask(URL).catch((error: unknown) => error)).toMatchObject({ kind: "not-found" });
  });
});

/** Answers each request to URL with the next of `statuses` (an ok one for 200, no answer at all for 0), counting them. */
function answering(...statuses: number[]): { asked: () => number } {
  let asked = 0;
  const handler = () => {
    const status = statuses[Math.min(asked++, statuses.length - 1)];
    if (status === 0) return HttpResponse.error();
    return status === 200 ? HttpResponse.json({ found: true }) : new HttpResponse(null, { status });
  };
  server.use(http.get(URL, handler), http.post(URL, handler));
  return { asked: () => asked };
}

/** The waits ask() made, in milliseconds. */
function waitsMade(): () => number[] {
  const waits = vi.spyOn(waiting, "for");
  return () => waits.mock.calls.map(([ms]) => ms);
}

/** What ask() answers or throws, with fake timers run to the end, as `work` does. */
async function settled<T>(work: () => Promise<T>): Promise<T | unknown> {
  const done = work().catch((error: unknown) => error);
  await vi.runAllTimersAsync();
  return done;
}

describe("asking again", () => {
  it("asks again after a failure that passes by itself, waiting longer each time, a little either way", async () => {
    vi.useFakeTimers();
    const service = answering(503, 502, 200);
    const waits = waitsMade();
    expect(await settled(() => within(60_000, () => bare.ask(URL)))).toBeInstanceOf(Response);
    expect(service.asked()).toBe(3);
    const [first, second] = waits();
    expect(first).toBeGreaterThanOrEqual(800);
    expect(first).toBeLessThanOrEqual(1200);
    expect(second).toBeGreaterThanOrEqual(1600);
    expect(second).toBeLessThanOrEqual(2400);
  });

  it("asks again when there's no answer at all", async () => {
    vi.useFakeTimers();
    const service = answering(0, 200);
    expect(await settled(() => within(60_000, () => bare.ask(URL)))).toBeInstanceOf(Response);
    expect(service.asked()).toBe(2);
  });

  it("waits as long as the service says", async () => {
    vi.useFakeTimers();
    let asked = 0;
    server.use(
      http.get(URL, () =>
        asked++ === 0
          ? new HttpResponse(null, { status: 429, headers: { "retry-after": "7" } })
          : HttpResponse.json({}),
      ),
    );
    const waits = waitsMade();
    await settled(() => within(60_000, () => bare.ask(URL)));
    expect(asked).toBe(2);
    expect(waits()).toContain(7000);
  });

  it("never asks again after a failure that needs someone, or a status the caller takes as an answer", async () => {
    for (const status of [400, 401, 403, 404]) {
      const service = answering(status, 200);
      await within(60_000, () => bare.ask(URL)).catch(() => undefined);
      expect(service.asked()).toBe(1);
    }
    const service = answering(503, 200);
    expect((await within(60_000, () => bare.ask(URL, { answers: [503] }))).status).toBe(503);
    expect(service.asked()).toBe(1);
  });

  it("gives up once the waits are used, with the last failure", async () => {
    vi.useFakeTimers();
    const service = answering(503);
    const failed = await settled(() => within(10 * 60_000, () => bare.ask(URL)));
    expect(failed).toMatchObject({ kind: "server-error", status: 503 });
    expect(service.asked()).toBe(WAITS.length + 1);
  });

  it("asks a request that would be done twice again only after too many requests, when the service did nothing", async () => {
    vi.useFakeTimers();
    const busy = answering(429, 200);
    await settled(() => within(60_000, () => bare.ask(URL, { method: "POST", repeat: "once" })));
    expect(busy.asked()).toBe(2);
    const down = answering(503, 200);
    expect(await settled(() => within(60_000, () => bare.ask(URL, { method: "POST", repeat: "once" })))).toMatchObject({
      status: 503,
    });
    expect(down.asked()).toBe(1);
    const same = answering(503, 200);
    await settled(() => within(60_000, () => bare.ask(URL, { method: "POST", repeat: "same-result" })));
    expect(same.asked()).toBe(2);
  });

  it("asks again only while there's time, as the work's deadline, the caller's or a page's says", async () => {
    vi.useFakeTimers();
    // A page's: one quick try again.
    const page = answering(503);
    await settled(() => bare.ask(URL));
    expect(page.asked()).toBe(2);
    // A deadline too near to try again in.
    const near = answering(503, 200);
    await settled(() => within(LEAST_TRY_MS, () => bare.ask(URL)));
    expect(near.asked()).toBe(1);
    // The caller's own, where it's sooner than the work's.
    const caller = answering(503, 200);
    await settled(() => within(60_000, () => bare.ask(URL, { until: Date.now() + LEAST_TRY_MS })));
    expect(caller.asked()).toBe(1);
  });

  it("gives each try the time left, up to the usual limit, but never less than the least worth trying with", async () => {
    answering(200);
    const timeout = vi.spyOn(AbortSignal, "timeout");
    await bare.ask(URL);
    await within(60_000, () => bare.ask(URL));
    await within(10_000, () => bare.ask(URL));
    await within(1, () => bare.ask(URL));
    const [none, long, short, least] = timeout.mock.calls.map(([ms]) => ms);
    expect(none).toBe(OUTSIDE_TIMEOUT_MS);
    expect(long).toBe(OUTSIDE_TIMEOUT_MS);
    expect(short).toBeLessThanOrEqual(10_000);
    expect(short).toBeGreaterThan(9_000);
    expect(least).toBe(LEAST_TRY_MS);
  });

  it("doesn't ask again once the caller's own signal has ended it", async () => {
    const service = answering(0, 200);
    const ended = AbortSignal.abort();
    await within(60_000, () => bare.ask(URL, { signal: ended })).catch(() => undefined);
    expect(service.asked()).toBe(0);
    const own = new AbortController();
    const asking = within(60_000, () => bare.ask(URL, { signal: own.signal })).catch((error: unknown) => error);
    own.abort();
    expect(await asking).toBeInstanceOf(OutsideFailure);
  });

  it("asks again without waiting in a fixture build, whose fakes answer at once", async () => {
    vi.stubEnv("DATA_FIXTURES", "1");
    let asked = 0;
    const faked = new MadeUp(null, () => new Response(null, { status: asked++ === 0 ? 503 : 200 }));
    const waits = waitsMade();
    expect((await within(60_000, () => faked.ask(URL))).status).toBe(200);
    expect(asked).toBe(2);
    expect(waits()).toEqual([]);
  });

  it("throws what isn't a service failing, without asking again", async () => {
    const broken = new MadeUp(null);
    vi.spyOn(broken, "refusal").mockImplementation(() => {
      throw new TypeError("a bug");
    });
    const service = answering(503, 200);
    expect(await within(60_000, () => broken.ask(URL)).catch((error: unknown) => error)).toBeInstanceOf(TypeError);
    expect(service.asked()).toBe(1);
  });
});

describe("againAfter", () => {
  const failure = (kind: FailureKind, retryAfter?: number) => new OutsideFailure("photon", kind, { retryAfter });
  const half = () => 0.5;

  it("waits WAITS' time after each try, for a failure that passes by itself", () => {
    for (const kind of ["unreachable", "timeout", "rate-limited", "server-error"] as const) {
      expect(WAITS.map((_, i) => againAfter(failure(kind), "reads", i, 0, Infinity, half))).toEqual(
        WAITS.map((seconds) => seconds * 1000),
      );
      expect(againAfter(failure(kind), "reads", WAITS.length, 0, Infinity, half)).toBeNull();
    }
  });

  it("never for one that needs someone", () => {
    for (const kind of ["unauthorised", "not-found", "refused", "unreadable"] as const) {
      expect(againAfter(failure(kind), "same-result", 0, 0, Infinity, half)).toBeNull();
    }
  });

  it("spreads each wait a fifth either way", () => {
    expect(againAfter(failure("timeout"), "reads", 0, 0, Infinity, () => 0)).toBe(800);
    expect(againAfter(failure("timeout"), "reads", 0, 0, Infinity, () => 1)).toBe(1200);
  });

  it("waits as the service says, and not at all past `until`", () => {
    expect(againAfter(failure("rate-limited", 30), "reads", 0, 0, Infinity, half)).toBe(30_000);
    expect(againAfter(failure("rate-limited", 30), "reads", 0, 0, 30_000 + LEAST_TRY_MS, half)).toBe(30_000);
    expect(againAfter(failure("rate-limited", 30), "reads", 0, 0, 30_000 + LEAST_TRY_MS - 1, half)).toBeNull();
    expect(againAfter(failure("timeout"), "reads", 0, 0, QUICK_MS, half)).toBe(1000);
  });

  it("asks a request that would be done twice again only after too many requests", () => {
    expect(againAfter(failure("rate-limited"), "once", 0, 0, Infinity, half)).toBe(1000);
    expect(againAfter(failure("timeout"), "once", 0, 0, Infinity, half)).toBeNull();
    expect(againAfter(failure("server-error"), "once", 0, 0, Infinity, half)).toBeNull();
  });
});

describe("methodOf", () => {
  it("gives a client library's method, with what happens if it's sent twice for one that sends", () => {
    expect(methodOf(undefined, "same-result")).toEqual({ method: "GET" });
    expect(methodOf("head", "same-result")).toEqual({ method: "HEAD" });
    expect(methodOf("put", "same-result")).toEqual({ method: "PUT", repeat: "same-result" });
  });
});

describe("json", () => {
  it("reads JSON past a byte-order mark", async () => {
    expect(await bare.json(new Response('﻿{"a":1}'), z.object({ a: z.number() }))).toEqual({ a: 1 });
  });

  it("fails as the service's for a page of HTML, even with a 200", async () => {
    const failed = await bare
      .json(new Response("<html>Down for maintenance</html>"), z.object({}))
      .catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(OutsideFailure);
    expect(failed).toMatchObject({ service: "photon", kind: "unreadable", status: 200 });
  });

  it("fails as the service's for JSON without a field that's described, saying what was asked", async () => {
    const answer = new Response('{"renamed":1}');
    await expect(bare.json(answer, z.object({ a: z.number() }), "/thing")).rejects.toMatchObject({
      service: "photon",
      kind: "unreadable",
      status: 200,
      message: expect.stringContaining("Photon's JSON for /thing isn't the shape we read: a:"),
    });
  });
});

describe("redirect", () => {
  const redirected = (status: number, location?: string) =>
    new Response(null, { status, headers: location === undefined ? {} : { location } });

  it("gives where a redirect leads, against the address asked", async () => {
    for (const status of REDIRECTS) {
      expect((await bare.redirect(redirected(status, "/elsewhere"), URL, {}))?.href).toBe(
        "https://made-up.example/elsewhere",
      );
    }
  });

  it("gives none for an answer that isn't a redirect", async () => {
    expect(await bare.redirect(new Response("page"), URL, {})).toBeNull();
  });

  it("refuses a redirect with nowhere to go", async () => {
    expect(await bare.redirect(redirected(302), URL, { asked: URL }).catch((error: unknown) => error)).toMatchObject({
      status: 302,
      message: `Photon answered 302 for ${URL}`,
    });
  });
});

describe("introduction", () => {
  it("names the organisation in hand, and its address", async () => {
    expect(await bare.introduction()).toBe("PauseAI UK (https://pauseai.uk)");
    expect(await inOrganisation(ALLIANCE_ORGANISATION, () => bare.introduction())).toBe(
      `March to Freeze AI (${ALLIANCE_ORIGIN})`,
    );
  });
});
