import { describe, expect, it, vi } from "vitest";
import {
  folderOf,
  organisationFor,
  organisationOfPath,
  pathInApp,
  pathOnAnyAddress,
  requestHost,
  ALLIANCE_HOST_PATTERN,
  ALLIANCE_HOSTS,
} from "./site-hosts";
import { DEFAULT_ORGANISATION, ORGANISATIONS, PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "./organisations";
import { FIXTURE_HOSTS, loopbackOrigins } from "./server/fixtures/fixture-env.mjs";

const at = (host?: string) => new Headers(host === undefined ? {} : { host });

describe("requestHost", () => {
  it("is the address asked for, without its case or port", () => {
    expect(requestHost(at("MarchToFreezeAI.Org:443"))).toBe("marchtofreezeai.org");
    expect(requestHost(at("localhost:3000"))).toBe("localhost");
    expect(requestHost(at())).toBe("");
  });

  it("goes by the Host alone, never a forwarded host someone could send", () => {
    expect(requestHost(new Headers({ host: "pauseai.uk", "x-forwarded-host": "marchtofreezeai.org" }))).toBe(
      "pauseai.uk",
    );
    expect(requestHost(at("Localhost:3000"))).toBe("localhost");
  });

  it("has a fixture build's other addresses be each organisation's own but the one any address works as", () => {
    const others = ORGANISATIONS.filter((organisation) => organisation !== DEFAULT_ORGANISATION);
    expect(FIXTURE_HOSTS).toEqual(others.map((organisation) => new URL(organisation.origin).host));
  });

  it("goes by the header that names an organisation's address in a build on fixture data, and in no other", () => {
    const asked = new Headers({ host: "localhost:4278", "x-fixture-host": "marchtofreezeai.org" });
    expect(requestHost(asked, true)).toBe("marchtofreezeai.org");
    expect(requestHost(asked)).toBe("localhost");
    expect(requestHost(at("localhost:4278"), true)).toBe("localhost");
  });

  it("takes a request to the address a fixture build serves an organisation at as one to that organisation's", () => {
    // As the storyboard's server is told: Safe AI Alliance US at a loopback address of its own, on the build's port.
    const served = loopbackOrigins("http://localhost:4278");
    expect(served).toEqual({ "marchtofreezeai.org": "http://127.0.0.2:4278" });
    expect(requestHost(at("127.0.0.2:4278"), true, served)).toBe("marchtofreezeai.org");
    // The build's own address is no organisation's, nor the same address at another port, nor any on another build.
    expect(requestHost(at("localhost:4278"), true, served)).toBe("localhost");
    expect(requestHost(at("127.0.0.2:9999"), true, served)).toBe("127.0.0.2");
    expect(requestHost(at("127.0.0.2:4278"), false, served)).toBe("127.0.0.2");
    // Next asking itself, at localhost, for the page an action redirects to, passes on the address the browser asked.
    const forwarded = new Headers({ host: "localhost:4278", "x-forwarded-host": "127.0.0.2:4278" });
    expect(requestHost(forwarded, true, served)).toBe("marchtofreezeai.org");
    expect(requestHost(forwarded, false, served)).toBe("localhost");
    // The header, where `npm run serve`'s proxy sends it, says whatever the Host.
    const proxied = new Headers({ host: "localhost:4278", "x-fixture-host": "marchtofreezeai.org" });
    expect(requestHost(proxied, true, served)).toBe("marchtofreezeai.org");
  });

  it("has a fixture build that was told Safe AI Alliance US's address give it the same headers there", async () => {
    vi.stubEnv("FIXTURE_BUILD", "1");
    vi.stubEnv("FIXTURE_ORIGINS", JSON.stringify(loopbackOrigins("http://localhost:4278")));
    vi.resetModules();
    const fresh = await import("./site-hosts");
    vi.unstubAllEnvs();
    const pattern = new RegExp(`^${fresh.ALLIANCE_HOST_PATTERN}$`);
    // Next matches a host without its port.
    expect(pattern.test("127.0.0.2")).toBe(true);
    expect(pattern.test("marchtofreezeai.org")).toBe(true);
    expect(pattern.test("127.0.0.1")).toBe(false);
    // Any other build has no such address.
    expect(new RegExp(`^${ALLIANCE_HOST_PATTERN}$`).test("127.0.0.2")).toBe(false);
  });

  it("gives next.config.ts a pattern that matches each of Safe AI Alliance US's hosts and nothing around them", () => {
    const pattern = new RegExp(`^${ALLIANCE_HOST_PATTERN}$`);
    for (const host of ALLIANCE_HOSTS) expect(pattern.test(host)).toBe(true);
    expect(pattern.test("notmarchtofreezeai.org")).toBe(false);
    expect(pattern.test("marchtofreezeai.org.example.com")).toBe(false);
  });
});

describe("organisationFor", () => {
  it("is the organisation whose address it is, whatever the page", () => {
    expect(organisationFor("marchtofreezeai.org", "/donate")).toBe(ALLIANCE_ORGANISATION);
    expect(organisationFor("www.marchtofreezeai.org")).toBe(ALLIANCE_ORGANISATION);
    expect(organisationFor("aitreaty.now")).toBe(ALLIANCE_ORGANISATION);
    expect(organisationFor("www.pauseai.uk", folderOf(ALLIANCE_ORGANISATION))).toBe(PAUSEAI_UK_ORGANISATION);
  });

  it("is the one whose folder the page is in on any other address, and the default's elsewhere", () => {
    const alliance = folderOf(ALLIANCE_ORGANISATION);
    expect(organisationFor("localhost", alliance)).toBe(ALLIANCE_ORGANISATION);
    expect(organisationFor("localhost", `${alliance}/register`)).toBe(ALLIANCE_ORGANISATION);
    expect(organisationFor("localhost", `${alliance}-not`)).toBe(DEFAULT_ORGANISATION);
    expect(organisationFor("localhost", "/pauseai-uk/donate")).toBe(PAUSEAI_UK_ORGANISATION);
    expect(organisationFor("deploy-preview-1--pauseaiuk.netlify.app")).toBe(DEFAULT_ORGANISATION);
  });
});

describe("folderOf", () => {
  it("is each organisation's slug, the folder of its pages and of its files", () => {
    expect(folderOf(PAUSEAI_UK_ORGANISATION)).toBe("/pauseai-uk");
    expect(folderOf(ALLIANCE_ORGANISATION)).toBe("/safeai-us");
    expect(organisationOfPath("/safeai-us/images/logo.svg")).toBe(ALLIANCE_ORGANISATION);
    expect(organisationOfPath("/donate")).toBeUndefined();
  });
});

describe("pathOnAnyAddress", () => {
  it("has the default organisation's pages at the top, and every other's under its folder", () => {
    expect(pathOnAnyAddress("/pauseai-uk")).toBe("/");
    expect(pathOnAnyAddress("/pauseai-uk/donate")).toBe("/donate");
    expect(pathOnAnyAddress("/pauseai-uk-not")).toBe("/pauseai-uk-not");
    expect(pathOnAnyAddress("/safeai-us")).toBe("/safeai-us");
    expect(pathOnAnyAddress("/staff/supporters")).toBe("/staff/supporters");
  });
});

describe("pathInApp", () => {
  it("serves the staff pages as they are where an organisation has any, and from its folder, its 404, where it has none", () => {
    expect(pathInApp(ALLIANCE_ORGANISATION, "/staff/supporters/people", true)).toBe("/staff/supporters/people");
    const none = { ...ALLIANCE_ORGANISATION, parts: [] };
    expect(pathInApp(none, "/staff/supporters/people", true)).toBe("/safeai-us/staff/supporters/people");
  });
});
