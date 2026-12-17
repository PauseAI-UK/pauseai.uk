import { describe, expect, it } from "vitest";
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
  PAUSEAI_UK_ORGANISATION,
  TREATY_ORGANISATION,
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
    expect(hostsOf(TREATY_ORGANISATION)).toEqual(["aitreaty.now", "www.aitreaty.now"]);
    expect(organisationOfHost("www.pauseai.uk")).toBe(PAUSEAI_UK_ORGANISATION);
    expect(organisationOfHost("localhost")).toBeUndefined();
    expect(organisationById(TREATY_ORGANISATION.id)).toBe(TREATY_ORGANISATION);
    expect(() => organisationById(99)).toThrow("No organisation has the id 99");
  });

  it("have a part by having it, its section or every part", () => {
    const some: Organisation = { ...TREATY_ORGANISATION, parts: ["supporters/people", "admin"] };
    expect(hasPart(some, "supporters/people")).toBe(true);
    expect(hasPart(some, "admin/errors")).toBe(true);
    expect(hasPart(some, "supporters/broadcasts")).toBe(false);
    expect(hasPart(PAUSEAI_UK_ORGANISATION, "supporters/broadcasts")).toBe(true);
    expect(hasPart(TREATY_ORGANISATION, "supporters/people")).toBe(true);
    expect(hasPart(TREATY_ORGANISATION, "supporters/campaigns")).toBe(false);
  });

  it("have a place by having its part, and the dashboard and Your account by having any staff pages", () => {
    expect(hasPlace(TREATY_ORGANISATION, "admin/keys")).toBe(true);
    expect(hasPlace(TREATY_ORGANISATION, "admin/sent-emails")).toBe(true);
    expect(hasPlace(TREATY_ORGANISATION, "supporters/blocked-addresses")).toBe(true);
    expect(hasPlace(TREATY_ORGANISATION, "supporters/campaigns")).toBe(false);
    expect(hasPlace(TREATY_ORGANISATION, "me")).toBe(true);
    expect(hasPlace(TREATY_ORGANISATION, "dashboard")).toBe(true);
    expect(hasPlace({ ...TREATY_ORGANISATION, parts: [] }, "me")).toBe(false);
  });

  it("have staff pages by having a part", () => {
    expect(hasStaffPages(PAUSEAI_UK_ORGANISATION)).toBe(true);
    expect(hasStaffPages(TREATY_ORGANISATION)).toBe(true);
    expect(hasStaffPages({ ...TREATY_ORGANISATION, parts: [] })).toBe(false);
  });

  it("say whether each is a chapter of PauseAI Global, its country's parliaments, and whether it loads postal codes", () => {
    expect(PAUSEAI_UK_ORGANISATION.globalChapter).toBe(true);
    expect(TREATY_ORGANISATION.globalChapter).toBe(false);
    expect(hasParliament(PAUSEAI_UK_ORGANISATION, "senedd")).toBe(true);
    expect(hasParliament(TREATY_ORGANISATION, "parliament")).toBe(false);
    // A UK postcode is looked up at postcodes.io as it's given; the US's ZIP codes are a list the job loads.
    expect(loadsPostalCodes(PAUSEAI_UK_ORGANISATION)).toBe(false);
    expect(loadsPostalCodes(TREATY_ORGANISATION)).toBe(true);
  });

  it("each have a Luma calendar where they have Events, which its pages read, and none read where there isn't", () => {
    for (const organisation of ORGANISATIONS.filter((each) => hasPart(each, "outreach/events"))) {
      expect(lumaCalendarOf(organisation), organisation.name).toMatch(/^https:\/\/luma\.com\//);
    }
    expect(() => lumaCalendarOf({ ...TREATY_ORGANISATION, lumaCalendar: null })).toThrow("has no Luma calendar");
  });

  it("open for a person what they've ticked of the parts it has", () => {
    expect(permissionsAt(PAUSEAI_UK_ORGANISATION, ["supporters", "admin/errors"])).toEqual([
      "supporters",
      "admin/errors",
    ]);
    const some: Organisation = { ...TREATY_ORGANISATION, parts: ["supporters/people", "admin"] };
    expect(permissionsAt(some, ["supporters", "admin/errors", "outreach"])).toEqual([
      "supporters/people",
      "admin/errors",
    ]);
    expect(permissionsAt(some, [])).toEqual([]);
  });

  it("write dates their country's way, say a time's zone where it has several, and ask about cookies where its law does", () => {
    expect(localeOf(PAUSEAI_UK_ORGANISATION)).toBe("en-GB");
    expect(localeOf(TREATY_ORGANISATION)).toBe("en-US");
    // What each calls a postal code, one and many.
    expect(postalCodeNameOf(PAUSEAI_UK_ORGANISATION)).toEqual({ one: "postcode", many: "postcodes" });
    expect(postalCodeNameOf(TREATY_ORGANISATION)).toEqual({ one: "ZIP code", many: "ZIP codes" });
    expect(hasSeveralTimeZones(PAUSEAI_UK_ORGANISATION)).toBe(false);
    expect(hasSeveralTimeZones(TREATY_ORGANISATION)).toBe(true);
    expect(asksCookieConsent(PAUSEAI_UK_ORGANISATION)).toBe(true);
    expect(asksCookieConsent(TREATY_ORGANISATION)).toBe(false);
  });

  it("call the regions their places are in their country's way, each named by its code", () => {
    expect(regionsOf(PAUSEAI_UK_ORGANISATION).label).toBe("Nation");
    expect(regionsOf(PAUSEAI_UK_ORGANISATION).names["northern-ireland"]).toBe("Northern Ireland");
    expect(regionsOf(TREATY_ORGANISATION).label).toBe("State");
    expect(regionsOf(TREATY_ORGANISATION).names.CA).toBe("California");
  });

  it("find their places by their country's place source, which says what the Near filter takes and whether a town needs its region", () => {
    expect(placeSourceOf(PAUSEAI_UK_ORGANISATION)).toBe("postcodes-io");
    expect(nearTakes(PAUSEAI_UK_ORGANISATION)).toBe("code or town");
    expect(townsHaveRegions("GB")).toBe(false);
    expect(placeSourceOf(TREATY_ORGANISATION)).toBe("postal-code-list");
    expect(nearTakes(TREATY_ORGANISATION)).toBe("code");
    expect(townsHaveRegions("US")).toBe(true);
  });

  it("are at the build's own address, but on the live site another organisation's is its own", () => {
    expect(addressOn(PAUSEAI_UK_ORGANISATION, "https://pauseai.uk", true)).toBe("https://pauseai.uk");
    expect(addressOn(TREATY_ORGANISATION, "https://pauseai.uk", true)).toBe("https://aitreaty.now");
    const preview = "https://deploy-preview-1--pauseaiuk.netlify.app";
    expect(addressOn(TREATY_ORGANISATION, preview, false)).toBe(preview);
    expect(addressOn(PAUSEAI_UK_ORGANISATION, "http://localhost:4278", false)).toBe("http://localhost:4278");
  });
});

describe("the site's own mailboxes", () => {
  it("are at each organisation's address's domain", () => {
    expect(siteMailbox(PAUSEAI_UK_ORGANISATION, "noreply")).toBe("noreply@pauseai.uk");
    expect(siteMailbox(TREATY_ORGANISATION, "hello")).toBe("hello@aitreaty.now");
    expect(broadcastSenderOf(TREATY_ORGANISATION)).toEqual({ name: "AI Treaty Now", email: "hello@aitreaty.now" });
  });

  it("are the site's alone where nobody reads them: noreply, never hello or a staff member's", () => {
    expect(isSiteNoreply(" NoReply@aitreaty.now ")).toBe(true);
    expect(isSiteNoreply("noreply@pauseai.uk")).toBe(true);
    expect(isSiteNoreply("hello@pauseai.uk")).toBe(false);
    expect(isSiteNoreply("jo@pauseai.uk")).toBe(false);
    expect(isSiteNoreply("noreply@example.org")).toBe(false);
  });

  it("connect at the organisation whose own domain they're at, whatever domains its staff log in from", () => {
    expect(isOwnAddress(TREATY_ORGANISATION, " Hello@AITreaty.now ")).toBe(true);
    expect(isOwnAddress(TREATY_ORGANISATION, "jo@pauseai.uk")).toBe(false);
    expect(isOwnAddress(PAUSEAI_UK_ORGANISATION, "jo@pauseai.uk")).toBe(true);
    expect(isOwnAddress(PAUSEAI_UK_ORGANISATION, "jo@sub.pauseai.uk")).toBe(false);
  });
});
