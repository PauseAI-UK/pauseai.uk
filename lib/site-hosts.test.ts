import { describe, expect, it } from "vitest";
import {
  organisationFor,
  requestHost,
  siteFor,
  TREATY_HOST_PATTERN,
  TREATY_HOSTS,
  TREATY_ORIGIN,
  TREATY_PATH,
  TREATY_WWW_PATTERN,
} from "./site-hosts";
import { DEFAULT_ORGANISATION, ORGANISATIONS, PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION } from "./organisations";
import { FIXTURE_HOSTS } from "./server/fixtures/fixture-env.mjs";

const at = (host?: string) => new Headers(host === undefined ? {} : { host });

describe("siteFor", () => {
  it("is the treaty's for AI Treaty Now's addresses, whatever their case or port", () => {
    expect(siteFor(at("aitreaty.now"))).toBe("treaty");
    expect(siteFor(at("www.aitreaty.now"))).toBe("treaty");
    expect(siteFor(at("AITreaty.Now:443"))).toBe("treaty");
  });

  it("is PauseAI UK's for its addresses", () => {
    expect(siteFor(at("pauseai.uk"))).toBe("pauseai-uk");
    expect(siteFor(at("www.pauseai.uk"))).toBe("pauseai-uk");
  });

  it("is both for any other address, or none", () => {
    expect(siteFor(at("deploy-preview-1--pauseaiuk.netlify.app"))).toBe("both");
    expect(siteFor(at("localhost:3000"))).toBe("both");
    expect(siteFor(at())).toBe("both");
  });

  it("goes by the Host alone, never a forwarded host someone could send", () => {
    expect(siteFor(new Headers({ host: "pauseai.uk", "x-forwarded-host": "aitreaty.now" }))).toBe("pauseai-uk");
    expect(requestHost(at("Localhost:3000"))).toBe("localhost");
  });

  it("has a fixture build's other addresses be each organisation's own but the one any address works as", () => {
    const others = ORGANISATIONS.filter((organisation) => organisation !== DEFAULT_ORGANISATION);
    expect(FIXTURE_HOSTS).toEqual(others.map((organisation) => new URL(organisation.origin).host));
  });

  it("goes by the header that names an organisation's address in a build on fixture data, and in no other", () => {
    const asked = new Headers({ host: "localhost:4278", "x-fixture-host": "aitreaty.now" });
    expect(requestHost(asked, true)).toBe("aitreaty.now");
    expect(requestHost(asked)).toBe("localhost");
    expect(siteFor(asked)).toBe("both");
    expect(requestHost(at("localhost:4278"), true)).toBe("localhost");
  });

  it("gives next.config.ts a pattern that matches each of AI Treaty Now's hosts and nothing around them", () => {
    const pattern = new RegExp(`^${TREATY_HOST_PATTERN}$`);
    for (const host of TREATY_HOSTS) expect(pattern.test(host)).toBe(true);
    expect(pattern.test("notaitreaty.now")).toBe(false);
    expect(pattern.test("aitreaty.now.example.com")).toBe(false);
  });

  it("gives next.config.ts a pattern for AI Treaty Now's www address alone, which it sends to its origin", () => {
    const pattern = new RegExp(`^${TREATY_WWW_PATTERN}$`);
    expect(TREATY_HOSTS.filter((host) => pattern.test(host))).toEqual(["www.aitreaty.now"]);
    expect(new URL(TREATY_ORIGIN).host).toBe("aitreaty.now");
  });
});

describe("organisationFor", () => {
  it("is the organisation whose address it is, whatever the page", () => {
    expect(organisationFor("aitreaty.now", "/donate")).toBe(TREATY_ORGANISATION);
    expect(organisationFor("www.pauseai.uk", TREATY_PATH)).toBe(PAUSEAI_UK_ORGANISATION);
  });

  it("is AI Treaty Now's at the treaty's page on an address that serves both, and the default's elsewhere", () => {
    expect(organisationFor("localhost", TREATY_PATH)).toBe(TREATY_ORGANISATION);
    expect(organisationFor("localhost", `${TREATY_PATH}/register`)).toBe(TREATY_ORGANISATION);
    expect(organisationFor("localhost", `${TREATY_PATH}-not`)).toBe(DEFAULT_ORGANISATION);
    expect(organisationFor("deploy-preview-1--pauseaiuk.netlify.app")).toBe(DEFAULT_ORGANISATION);
  });
});
