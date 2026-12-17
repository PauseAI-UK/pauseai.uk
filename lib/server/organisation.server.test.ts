import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_ORGANISATION, PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { newRequest } from "@/tests/request-cache";
import { query, transaction } from "./db.server";
import {
  currentOrganisation,
  givenOrganisation,
  inOrganisation,
  requestOrganisation,
  setOrganisationOutsideRequests,
} from "./organisation.server";

// The address of the request in hand, as Next's headers() gives it; outside one, it throws as Next does.
const request = vi.hoisted(() => ({ host: undefined as string | undefined, error: undefined as Error | undefined }));
vi.mock("next/headers", async (importActual) => ({
  ...(await importActual<typeof import("next/headers")>()),
  headers: async () => {
    if (request.error) throw request.error;
    if (request.host === undefined) throw new Error("`headers` was called outside a request scope");
    return new Headers({ host: request.host });
  },
}));

// React's cache() as a page or a Server Action has it: one answer a request, until newRequest().
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: (await import("@/tests/request-cache")).cache,
}));

afterEach(() => {
  request.host = undefined;
  request.error = undefined;
  newRequest();
  setOrganisationOutsideRequests(DEFAULT_ORGANISATION);
});

describe("the organisation the work in hand is for", () => {
  it("is the request's, by the address it was made to", async () => {
    request.host = "marchtofreezeai.org";
    expect(await currentOrganisation()).toBe(ALLIANCE_ORGANISATION);
    request.host = "www.pauseai.uk:443";
    expect(await currentOrganisation()).toBe(PAUSEAI_UK_ORGANISATION);
    request.host = "localhost";
    expect(await currentOrganisation()).toBe(DEFAULT_ORGANISATION);
    expect(await requestOrganisation("/safeai-us")).toBe(ALLIANCE_ORGANISATION);
  });

  it("is the one it was given, whatever the request, across awaits and for the work alone", async () => {
    request.host = "pauseai.uk";
    const seen = await inOrganisation(ALLIANCE_ORGANISATION, async () => {
      await new Promise((resolve) => setTimeout(resolve, 1));
      return [givenOrganisation(), await currentOrganisation()];
    });
    expect(seen).toEqual([ALLIANCE_ORGANISATION, ALLIANCE_ORGANISATION]);
    expect(givenOrganisation()).toBeUndefined();
    expect(await currentOrganisation()).toBe(PAUSEAI_UK_ORGANISATION);
  });

  it("is none outside a request, so the database is sent nothing; in the unit tests, it's theirs", async () => {
    expect(await requestOrganisation()).toBeUndefined();
    expect(await currentOrganisation()).toBe(DEFAULT_ORGANISATION);
    setOrganisationOutsideRequests(undefined);
    await expect(currentOrganisation()).rejects.toThrow("No organisation");
    await expect(query("SELECT 1")).rejects.toThrow("No organisation");
    await expect(transaction(() => Promise.resolve())).rejects.toThrow("No organisation");
  });

  it("lets Next's own error through, which says a page being built ahead of time needs a request", async () => {
    const needsRequest = Object.assign(new Error("Dynamic server usage: headers"), { digest: "DYNAMIC_SERVER_USAGE" });
    request.error = needsRequest;
    await expect(requestOrganisation()).rejects.toBe(needsRequest);
    await expect(currentOrganisation()).rejects.toBe(needsRequest);
  });

  it("is known without waiting once it was given, or once the page or action in hand has asked", async () => {
    // Loaded afresh, as the tests' setup loaded the module before React's cache() was stood in for: so the
    // organisations are its own copies, equal to these.
    vi.resetModules();
    const fresh = await import("./organisation.server");
    request.host = "marchtofreezeai.org";
    expect(fresh.knownOrganisation()).toBeUndefined();
    await fresh.currentOrganisation();
    expect(fresh.knownOrganisation()).toEqual(ALLIANCE_ORGANISATION);
    // The next page asks afresh.
    newRequest();
    expect(fresh.knownOrganisation()).toBeUndefined();
    const given = await fresh.inOrganisation(PAUSEAI_UK_ORGANISATION, async () => fresh.knownOrganisation());
    expect(given).toEqual(PAUSEAI_UK_ORGANISATION);
  });
});
