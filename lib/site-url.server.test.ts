import { ALLIANCE_HOST, ALLIANCE_ORIGIN } from "@/lib/site-hosts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { inOrganisation, setOrganisationOutsideRequests } from "@/lib/server/organisation.server";
import { apiAddressIfKnown, currentSite, siteOf } from "./site-url.server";

/** The request in hand: the address it was made to, or none outside a request, or what asking for its headers throws. */
const request: { host?: string; error?: Error } = {};
vi.mock("next/headers", () => ({
  headers: async () => {
    if (request.error) throw request.error;
    if (request.host === undefined) throw new Error("`headers` was called outside a request scope");
    return new Headers({ host: request.host });
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  request.host = undefined;
  request.error = undefined;
  setOrganisationOutsideRequests(PAUSEAI_UK_ORGANISATION);
});

/** The live site: its own address is PauseAI UK's, and each other organisation has its own. */
function live() {
  vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
  vi.stubEnv("DEPLOY_CONTEXT", "production");
}

/** A request as it's made to `host`, whose headers are what the work in hand has to go by. */
function askedAt(host: string) {
  setOrganisationOutsideRequests(undefined);
  request.host = host;
}

describe("currentSite", () => {
  it("is the site of the organisation whose address the request in hand was made to", async () => {
    live();
    // As in a page, a Server Action or a route: nothing has been told the organisation, so it's the request's.
    askedAt(ALLIANCE_HOST);
    const site = await currentSite();
    expect(site.organisation).toBe(ALLIANCE_ORGANISATION);
    expect(site.url("/contact-preferences/t").href).toBe(`${ALLIANCE_ORIGIN}/contact-preferences/t`);
    askedAt("pauseai.uk");
    expect((await currentSite()).url("/staff/login?sent=1").href).toBe("https://pauseai.uk/staff/login?sent=1");
  });

  it("is the site of the organisation the work was given, whatever request started it", async () => {
    live();
    // A job's run, for each organisation in turn, started by a call to PauseAI UK's address.
    askedAt("pauseai.uk");
    const site = await inOrganisation(ALLIANCE_ORGANISATION, currentSite);
    expect(site.url("/staff").href).toBe(`${ALLIANCE_ORIGIN}/staff`);
  });

  it("is at the deploy's own address on any build but the live one, which serves every organisation's pages there", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "deploy-preview");
    vi.stubEnv("SITE_ORIGIN", "https://deploy-preview-1--pauseaiuk.netlify.app");
    const site = await inOrganisation(ALLIANCE_ORGANISATION, currentSite);
    expect(site.url("/staff").href).toBe("https://deploy-preview-1--pauseaiuk.netlify.app/staff");
  });

  it("is at the address a local build was asked at, from the request's Host, which nothing else sets", async () => {
    vi.stubEnv("SITE_ORIGIN", "");
    vi.stubEnv("DEPLOY_CONTEXT", "local");
    askedAt("localhost:3001");
    expect((await currentSite()).url("/contact-preferences/t").href).toBe(
      "http://localhost:3001/contact-preferences/t",
    );
  });

  it("refuses to guess on a build that can't say its own address", async () => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    // A build Netlify made never goes by the Host, which whoever sends the request sets.
    vi.stubEnv("SITE_ORIGIN", "");
    request.host = "evil.example";
    await expect(currentSite()).rejects.toThrow("SITE_ORIGIN isn't set");
    // A local build has no Host to go by outside a request, nor in one that names none.
    vi.stubEnv("DEPLOY_CONTEXT", "local");
    request.host = undefined;
    await expect(currentSite()).rejects.toThrow("SITE_ORIGIN isn't set");
    request.host = "";
    await expect(currentSite()).rejects.toThrow("SITE_ORIGIN isn't set");
  });

  it("lets Next's own error through, which says a page being built ahead of time needs a request", async () => {
    vi.stubEnv("SITE_ORIGIN", "");
    vi.stubEnv("DEPLOY_CONTEXT", "local");
    const needsRequest = Object.assign(new Error("Dynamic server usage: headers"), { digest: "DYNAMIC_SERVER_USAGE" });
    request.error = needsRequest;
    await expect(inOrganisation(ALLIANCE_ORGANISATION, currentSite)).rejects.toBe(needsRequest);
  });
});

describe("siteOf", () => {
  const request = (url: string, host: string) => new Request(url, { headers: { host } });

  it("is the site of the organisation the request was made to, at the deploy's own address, not the request's", () => {
    live();
    // On Netlify the request's own URL is netlify.app's, whatever address it was made to.
    const atAlliance = request("https://main--pauseaiuk.netlify.app/staff", ALLIANCE_HOST);
    expect(siteOf(atAlliance).organisation).toBe(ALLIANCE_ORGANISATION);
    expect(siteOf(atAlliance).url("/staff/login").href).toBe(`${ALLIANCE_ORIGIN}/staff/login`);
    const atUk = request("https://main--pauseaiuk.netlify.app/staff/api/callback?token=t", "pauseai.uk");
    expect(siteOf(atUk).url("/staff/login?sent=1").href).toBe("https://pauseai.uk/staff/login?sent=1");
  });

  it("is at the request's own address on a local build, and refuses to guess on any other with none set", () => {
    vi.stubEnv("SITE_ORIGIN", "");
    vi.stubEnv("DEPLOY_CONTEXT", "local");
    const local = request("http://localhost:3000/staff/api/login", "localhost:3000");
    expect(siteOf(local).url("/staff").href).toBe("http://localhost:3000/staff");
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    expect(() => siteOf(local)).toThrow("SITE_ORIGIN isn't set");
  });
});

it("knows the deploy's address that serves the API, whichever organisation the work is for", async () => {
  live();
  expect(apiAddressIfKnown()).toBe("https://pauseai.uk");
  expect(await inOrganisation(ALLIANCE_ORGANISATION, async () => apiAddressIfKnown())).toBe("https://pauseai.uk");
  vi.stubEnv("DEPLOY_CONTEXT", "deploy-preview");
  vi.stubEnv("SITE_ORIGIN", "https://deploy-preview-1--pauseaiuk.netlify.app");
  expect(await inOrganisation(ALLIANCE_ORGANISATION, async () => apiAddressIfKnown())).toBe(
    "https://deploy-preview-1--pauseaiuk.netlify.app",
  );
  vi.stubEnv("SITE_ORIGIN", "");
  expect(apiAddressIfKnown()).toBeUndefined();
});
