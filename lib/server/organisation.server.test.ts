import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_ORGANISATION, PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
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

afterEach(() => {
  request.host = undefined;
  request.error = undefined;
  setOrganisationOutsideRequests(DEFAULT_ORGANISATION);
});

describe("the organisation the work in hand is for", () => {
  it("is the request's, by the address it was made to", async () => {
    request.host = ALLIANCE_HOST;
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

  it("is the one it was given in every copy of the module, as the server's start and its pages are bundled apart", async () => {
    vi.resetModules();
    const another = await import("./organisation.server");
    expect(another.inOrganisation).not.toBe(inOrganisation);
    const seen = await inOrganisation(ALLIANCE_ORGANISATION, async () => another.givenOrganisation()?.slug);
    expect(seen).toBe(ALLIANCE_ORGANISATION.slug);
  });

  it("lets Next's own error through, which says a page being built ahead of time needs a request", async () => {
    const needsRequest = Object.assign(new Error("Dynamic server usage: headers"), { digest: "DYNAMIC_SERVER_USAGE" });
    request.error = needsRequest;
    await expect(requestOrganisation()).rejects.toBe(needsRequest);
    await expect(currentOrganisation()).rejects.toBe(needsRequest);
  });
});
