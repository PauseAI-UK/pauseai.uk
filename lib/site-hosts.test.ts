import { describe, expect, it } from "vitest";
import {
  folderOf,
  organisationFor,
  organisationOfPath,
  pathInApp,
  pathOnAnyAddress,
  requestHost,
  TREATY_HOST_PATTERN,
  TREATY_HOSTS,
} from "./site-hosts";
import { DEFAULT_ORGANISATION, ORGANISATIONS, PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION } from "./organisations";
import { FIXTURE_HOSTS } from "./server/fixtures/fixture-env.mjs";

const at = (host?: string) => new Headers(host === undefined ? {} : { host });

describe("requestHost", () => {
  it("is the address asked for, without its case or port", () => {
    expect(requestHost(at("AITreaty.Now:443"))).toBe("aitreaty.now");
    expect(requestHost(at("localhost:3000"))).toBe("localhost");
    expect(requestHost(at())).toBe("");
  });

  it("goes by the Host alone, never a forwarded host someone could send", () => {
    expect(requestHost(new Headers({ host: "pauseai.uk", "x-forwarded-host": "aitreaty.now" }))).toBe("pauseai.uk");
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
    expect(requestHost(at("localhost:4278"), true)).toBe("localhost");
  });

  it("gives next.config.ts a pattern that matches each of AI Treaty Now's hosts and nothing around them", () => {
    const pattern = new RegExp(`^${TREATY_HOST_PATTERN}$`);
    for (const host of TREATY_HOSTS) expect(pattern.test(host)).toBe(true);
    expect(pattern.test("notaitreaty.now")).toBe(false);
    expect(pattern.test("aitreaty.now.example.com")).toBe(false);
  });
});

describe("organisationFor", () => {
  it("is the organisation whose address it is, whatever the page", () => {
    expect(organisationFor("aitreaty.now", "/donate")).toBe(TREATY_ORGANISATION);
    expect(organisationFor("www.aitreaty.now")).toBe(TREATY_ORGANISATION);
    expect(organisationFor("www.pauseai.uk", folderOf(TREATY_ORGANISATION))).toBe(PAUSEAI_UK_ORGANISATION);
  });

  it("is the one whose folder the page is in on any other address, and the default's elsewhere", () => {
    const treaty = folderOf(TREATY_ORGANISATION);
    expect(organisationFor("localhost", treaty)).toBe(TREATY_ORGANISATION);
    expect(organisationFor("localhost", `${treaty}/register`)).toBe(TREATY_ORGANISATION);
    expect(organisationFor("localhost", `${treaty}-not`)).toBe(DEFAULT_ORGANISATION);
    expect(organisationFor("localhost", "/pauseai-uk/donate")).toBe(PAUSEAI_UK_ORGANISATION);
    expect(organisationFor("deploy-preview-1--pauseaiuk.netlify.app")).toBe(DEFAULT_ORGANISATION);
  });
});

describe("folderOf", () => {
  it("is each organisation's slug, the folder of its pages and of its files", () => {
    expect(folderOf(PAUSEAI_UK_ORGANISATION)).toBe("/pauseai-uk");
    expect(folderOf(TREATY_ORGANISATION)).toBe("/ai-treaty-now");
    expect(organisationOfPath("/ai-treaty-now/images/logo.svg")).toBe(TREATY_ORGANISATION);
    expect(organisationOfPath("/donate")).toBeUndefined();
  });
});

describe("pathOnAnyAddress", () => {
  it("has the default organisation's pages at the top, and every other's under its folder", () => {
    expect(pathOnAnyAddress("/pauseai-uk")).toBe("/");
    expect(pathOnAnyAddress("/pauseai-uk/donate")).toBe("/donate");
    expect(pathOnAnyAddress("/pauseai-uk-not")).toBe("/pauseai-uk-not");
    expect(pathOnAnyAddress("/ai-treaty-now")).toBe("/ai-treaty-now");
    expect(pathOnAnyAddress("/staff/supporters")).toBe("/staff/supporters");
  });
});

describe("pathInApp", () => {
  it("serves the staff pages as they are where an organisation has any, and from its folder, its 404, where it has none", () => {
    expect(pathInApp(TREATY_ORGANISATION, "/staff/supporters/people", true)).toBe("/staff/supporters/people");
    const none = { ...TREATY_ORGANISATION, parts: [] };
    expect(pathInApp(none, "/staff/supporters/people", true)).toBe("/ai-treaty-now/staff/supporters/people");
  });
});
