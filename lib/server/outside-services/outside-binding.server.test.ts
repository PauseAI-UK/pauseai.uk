import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { TREATY_ORGANISATION } from "@/lib/organisations";
import { inOrganisation } from "@/lib/server/organisation.server";
import { noFake } from "@/lib/server/fixtures/fakes/none";
import { type KeyFrom, OutsideBinding, REDIRECTS } from "./outside-binding.server";
import { OutsideFailure } from "./outside-failure.server";

const { organisationKey } = vi.hoisted(() => ({ organisationKey: vi.fn() }));
vi.mock("@/lib/server/organisation-keys.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/organisation-keys.server")>()),
  organisationKey,
}));

/** A binding of a made-up service's, as Photon, whose key is where `keyFrom` says. */
class MadeUp extends OutsideBinding {
  readonly service = "photon";
  readonly hosts = ["made-up.example"];
  readonly fake = noFake;
  constructor(readonly keyFrom: KeyFrom) {
    super();
  }
}

const URL = "https://made-up.example/thing";
const bare = new MadeUp(null);

afterEach(() => {
  organisationKey.mockReset();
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
    expect(await bare.json(await bare.ask(URL))).toEqual({ found: true });
  });

  it("throws for one that isn't, saying what was asked only where told", async () => {
    server.use(http.get(URL, () => new HttpResponse(null, { status: 500, headers: { "retry-after": "7" } })));
    expect(await bare.ask(URL).catch((error: unknown) => error)).toMatchObject({
      service: "photon",
      kind: "refused",
      status: 500,
      retryAfter: 7,
      message: "Photon answered 500",
    });
    expect(await bare.ask(URL, { asked: "/thing" }).catch((error: unknown) => error)).toMatchObject({
      message: "Photon answered 500 for /thing",
    });
  });

  it("gives a status the caller names as an answer", async () => {
    server.use(http.get(URL, () => new HttpResponse(null, { status: 404 })));
    expect((await bare.ask(URL, { answers: [404] })).status).toBe(404);
    expect(await bare.ask(URL).catch((error: unknown) => error)).toMatchObject({ kind: "not-found" });
  });
});

describe("json", () => {
  it("reads JSON past a byte-order mark", async () => {
    expect(await bare.json(new Response('﻿{"a":1}'))).toEqual({ a: 1 });
  });

  it("fails as the service's for a page of HTML, even with a 200", async () => {
    const failed = await bare.json(new Response("<html>Down for maintenance</html>")).catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(OutsideFailure);
    expect(failed).toMatchObject({ service: "photon", kind: "refused", status: 200 });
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
    expect(await inOrganisation(TREATY_ORGANISATION, () => bare.introduction())).toBe(
      "AI Treaty Now (https://aitreaty.now)",
    );
  });
});
