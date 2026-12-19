import { describe, expect, it, vi } from "vitest";
import {
  addressOn,
  broadcastSenderOf,
  hasParliament,
  isOwnAddress,
  loadsPostalCodes,
  lumaCalendarOf,
  isSiteNoreply,
  siteMailbox,
  asksCookieConsent,
  hasPart,
  hasPlace,
  hasSeveralTimeZones,
  hasStaffPages,
  hostsOf,
  localeOf,
  nearTakes,
  placeSourceOf,
  postalCodeNameOf,
  townsHaveRegions,
  ORGANISATIONS,
  regionsOf,
  permissionsAt,
  organisationById,
  organisationOfHost,
  pageElsewhere,
  PAUSEAI_UK_ORGANISATION,
  ALLIANCE_ORGANISATION,
  type Organisation,
} from "./organisations";

describe("the organisations", () => {
  it("each have an id and addresses of their own", () => {
    const ids = ORGANISATIONS.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    const hosts = ORGANISATIONS.flatMap((organisation) => hostsOf(organisation));
    expect(new Set(hosts).size).toBe(hosts.length);
  });

  it("are found by an address of theirs, and by id", () => {
    expect(hostsOf(ALLIANCE_ORGANISATION).slice(0, 2)).toEqual(["marchtofreeze.ai", "www.marchtofreeze.ai"]);
    expect(organisationOfHost("aitreaty.now")).toBe(ALLIANCE_ORGANISATION);
    expect(organisationOfHost("www.pauseai.uk")).toBe(PAUSEAI_UK_ORGANISATION);
    expect(organisationOfHost("localhost")).toBeUndefined();
    expect(organisationById(ALLIANCE_ORGANISATION.id)).toBe(ALLIANCE_ORGANISATION);
    expect(() => organisationById(99)).toThrow("No organisation has the id 99");
  });

  it("have a part by having it, its section or every part", () => {
    const some: Organisation = { ...ALLIANCE_ORGANISATION, parts: ["supporters/people", "admin"] };
    expect(hasPart(some, "supporters/people")).toBe(true);
    expect(hasPart(some, "admin/errors")).toBe(true);
    expect(hasPart(some, "supporters/broadcasts")).toBe(false);
    expect(hasPart(PAUSEAI_UK_ORGANISATION, "supporters/broadcasts")).toBe(true);
    expect(hasPart(ALLIANCE_ORGANISATION, "supporters/people")).toBe(true);
    expect(hasPart(ALLIANCE_ORGANISATION, "supporters/campaigns")).toBe(false);
  });

  it("have a place by having its part, and the dashboard and Your account by having any staff pages", () => {
    expect(hasPlace(ALLIANCE_ORGANISATION, "admin/keys")).toBe(true);
    expect(hasPlace(ALLIANCE_ORGANISATION, "admin/sent-emails")).toBe(true);
    expect(hasPlace(ALLIANCE_ORGANISATION, "supporters/blocked-addresses")).toBe(true);
    expect(hasPlace(ALLIANCE_ORGANISATION, "supporters/campaigns")).toBe(false);
    expect(hasPlace(ALLIANCE_ORGANISATION, "me")).toBe(true);
    expect(hasPlace(ALLIANCE_ORGANISATION, "dashboard")).toBe(true);
    expect(hasPlace({ ...ALLIANCE_ORGANISATION, parts: [] }, "me")).toBe(false);
  });

  it("have staff pages by having a part", () => {
    expect(hasStaffPages(PAUSEAI_UK_ORGANISATION)).toBe(true);
    expect(hasStaffPages(ALLIANCE_ORGANISATION)).toBe(true);
    expect(hasStaffPages({ ...ALLIANCE_ORGANISATION, parts: [] })).toBe(false);
  });

  it("say whether each is a chapter of PauseAI Global, its country's parliaments, and whether it loads postal codes", () => {
    expect(PAUSEAI_UK_ORGANISATION.globalChapter).toBe(true);
    expect(ALLIANCE_ORGANISATION.globalChapter).toBe(false);
    expect(hasParliament(PAUSEAI_UK_ORGANISATION, "senedd")).toBe(true);
    expect(hasParliament(ALLIANCE_ORGANISATION, "parliament")).toBe(false);
    // A UK postcode is looked up at postcodes.io as it's given; the US's ZIP codes are a list the job loads.
    expect(loadsPostalCodes(PAUSEAI_UK_ORGANISATION)).toBe(false);
    expect(loadsPostalCodes(ALLIANCE_ORGANISATION)).toBe(true);
  });

  it("each have a Luma calendar where they have Events, which its pages read, and none read where there isn't", () => {
    for (const organisation of ORGANISATIONS.filter((each) => hasPart(each, "outreach/events"))) {
      expect(lumaCalendarOf(organisation), organisation.name).toMatch(/^https:\/\/luma\.com\//);
    }
    expect(() => lumaCalendarOf({ ...ALLIANCE_ORGANISATION, lumaCalendar: null })).toThrow("has no Luma calendar");
  });

  it("open for a person what they've ticked of the parts it has", () => {
    expect(permissionsAt(PAUSEAI_UK_ORGANISATION, ["supporters", "admin/errors"])).toEqual([
      "supporters",
      "admin/errors",
    ]);
    const some: Organisation = { ...ALLIANCE_ORGANISATION, parts: ["supporters/people", "admin"] };
    expect(permissionsAt(some, ["supporters", "admin/errors", "outreach"])).toEqual([
      "supporters/people",
      "admin/errors",
    ]);
    expect(permissionsAt(some, [])).toEqual([]);
  });

  it("write dates their country's way, say a time's zone where it has several, and ask about cookies where its law does", () => {
    expect(localeOf(PAUSEAI_UK_ORGANISATION)).toBe("en-GB");
    expect(localeOf(ALLIANCE_ORGANISATION)).toBe("en-US");
    // What each calls a postal code, one and many.
    expect(postalCodeNameOf(PAUSEAI_UK_ORGANISATION)).toEqual({ one: "postcode", many: "postcodes" });
    expect(postalCodeNameOf(ALLIANCE_ORGANISATION)).toEqual({ one: "ZIP code", many: "ZIP codes" });
    expect(hasSeveralTimeZones(PAUSEAI_UK_ORGANISATION)).toBe(false);
    expect(hasSeveralTimeZones(ALLIANCE_ORGANISATION)).toBe(true);
    expect(asksCookieConsent(PAUSEAI_UK_ORGANISATION)).toBe(true);
    expect(asksCookieConsent(ALLIANCE_ORGANISATION)).toBe(false);
  });

  it("call the regions their places are in their country's way, each named by its code", () => {
    expect(regionsOf(PAUSEAI_UK_ORGANISATION).label).toBe("Nation");
    expect(regionsOf(PAUSEAI_UK_ORGANISATION).names["northern-ireland"]).toBe("Northern Ireland");
    expect(regionsOf(ALLIANCE_ORGANISATION).label).toBe("State");
    expect(regionsOf(ALLIANCE_ORGANISATION).names.CA).toBe("California");
  });

  it("find their places by their country's place source, which says what the Near filter takes and whether a town needs its region", () => {
    expect(placeSourceOf(PAUSEAI_UK_ORGANISATION)).toBe("postcodes-io");
    expect(nearTakes(PAUSEAI_UK_ORGANISATION)).toBe("code or town");
    expect(townsHaveRegions("GB")).toBe(false);
    expect(placeSourceOf(ALLIANCE_ORGANISATION)).toBe("postal-code-list");
    expect(nearTakes(ALLIANCE_ORGANISATION)).toBe("code or city");
    expect(townsHaveRegions("US")).toBe(true);
  });

  it("are each at their own address on the live site, and at the build's own on any other build", () => {
    expect(addressOn(PAUSEAI_UK_ORGANISATION, "https://pauseai.uk", true)).toBe("https://pauseai.uk");
    expect(addressOn(ALLIANCE_ORGANISATION, "https://pauseai.uk", true)).toBe("https://marchtofreeze.ai");
    // Each by its own entry, whatever the deploy says its address is.
    expect(addressOn(PAUSEAI_UK_ORGANISATION, "https://main--pauseaiuk.netlify.app", true)).toBe("https://pauseai.uk");
    const preview = "https://deploy-preview-1--pauseaiuk.netlify.app";
    expect(addressOn(ALLIANCE_ORGANISATION, preview, false)).toBe(preview);
    expect(addressOn(PAUSEAI_UK_ORGANISATION, "http://localhost:4278", false)).toBe("http://localhost:4278");
  });

  it("are each at an address of their own on a build on fixture data that was told them", async () => {
    const build = "http://localhost:4278";
    const served = { "marchtofreeze.ai": "http://127.0.0.2:4278" };
    expect(addressOn(ALLIANCE_ORGANISATION, build, false, served)).toBe("http://127.0.0.2:4278");
    // One the build wasn't told of is at the build's own address, as PauseAI UK is.
    expect(addressOn(PAUSEAI_UK_ORGANISATION, build, false, served)).toBe(build);
    expect(addressOn(ALLIANCE_ORGANISATION, build, false, {})).toBe(build);
    // Only a build on fixture data reads what it was told.
    vi.stubEnv("FIXTURE_ORIGINS", JSON.stringify(served));
    vi.resetModules();
    expect((await import("./organisations")).FIXTURE_ORIGINS).toEqual({});
    vi.stubEnv("FIXTURE_BUILD", "1");
    vi.resetModules();
    expect((await import("./organisations")).FIXTURE_ORIGINS).toEqual(served);
    // One that wasn't told has none.
    vi.stubEnv("FIXTURE_ORIGINS", "");
    vi.resetModules();
    expect((await import("./organisations")).FIXTURE_ORIGINS).toEqual({});
    vi.unstubAllEnvs();
  });
});

describe("a page elsewhere", () => {
  it("is on the other organisation's site, and nowhere when it's the same organisation's", () => {
    expect(pageElsewhere(ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION, "/march")).toBe("https://pauseai.uk/march");
    expect(pageElsewhere(ALLIANCE_ORGANISATION, ALLIANCE_ORGANISATION, "/")).toBeNull();
  });
});

describe("the site's own mailboxes", () => {
  it("are at each organisation's address's domain", () => {
    expect(siteMailbox(PAUSEAI_UK_ORGANISATION, "noreply")).toBe("noreply@pauseai.uk");
    expect(siteMailbox(ALLIANCE_ORGANISATION, "hello")).toBe("hello@safeaialliance.us");
    expect(broadcastSenderOf(ALLIANCE_ORGANISATION)).toEqual({
      name: "Safe AI Alliance US",
      email: "hello@safeaialliance.us",
    });
  });

  it("are the site's alone where nobody reads them: noreply, never hello or a staff member's", () => {
    expect(isSiteNoreply(" NoReply@safeaialliance.us ")).toBe(true);
    expect(isSiteNoreply("noreply@pauseai.uk")).toBe(true);
    expect(isSiteNoreply("hello@pauseai.uk")).toBe(false);
    expect(isSiteNoreply("jo@pauseai.uk")).toBe(false);
    expect(isSiteNoreply("noreply@example.org")).toBe(false);
  });

  it("connect at the organisation whose own domain they're at, whatever domains its staff log in from", () => {
    expect(isOwnAddress(ALLIANCE_ORGANISATION, " Hello@SafeAIAlliance.us ")).toBe(true);
    expect(isOwnAddress(ALLIANCE_ORGANISATION, "jo@pauseai.uk")).toBe(false);
    expect(isOwnAddress(PAUSEAI_UK_ORGANISATION, "jo@pauseai.uk")).toBe(true);
    expect(isOwnAddress(PAUSEAI_UK_ORGANISATION, "jo@sub.pauseai.uk")).toBe(false);
  });
});
