import { staffHref } from "@/lib/staff-links";
import { describe, expect, it } from "vitest";
import { SUPPORTER_SOURCES } from "@/lib/supporters/supporters";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { partOf } from "@/lib/staff-sections";
import {
  BY_CAMPAIGN,
  countsByGroup,
  isCampaignMetric,
  isSeriesMetric,
  SOURCE_GROUPS,
  TILES,
  tilesFor,
} from "./dashboard";

describe("the chart of new supporters' parts", () => {
  it("has every source in exactly one, and few enough parts for the chart's ten colours, the marches' without those who only asked for one nearby", () => {
    const grouped = Object.values(SOURCE_GROUPS).flat();
    expect([...grouped].sort()).toEqual([...SUPPORTER_SOURCES].sort());
    expect(Object.keys(SOURCE_GROUPS).length).toBeLessThanOrEqual(10);
    expect(SOURCE_GROUPS.marches).not.toContain("march-interest");
    // A part of its own, after them, so the others keep their colours.
    expect(Object.entries(SOURCE_GROUPS).at(-2)).toEqual(["march-interest", ["march-interest", "march-interest-city"]]);
  });

  it("adds a bar's sources up into its parts, leaving out a part with none", () => {
    expect(countsByGroup({ "email-your-mp": 3, "web-form-before-box": 2, luma: 1, "whatsapp-join": 0 })).toEqual({
      letters: 5,
      luma: 1,
    });
  });
});

it("knows which metrics have a bar by campaign, and which a sparkline", () => {
  expect(isCampaignMetric("lettersSent")).toBe(true);
  expect(isCampaignMetric("eventsHeld")).toBe(false);
  expect(isSeriesMetric("eventRegistrations")).toBe(true);
  expect(isSeriesMetric("lettersSent")).toBe(false);
});

describe("the politicians agreed tile", () => {
  it("leads to the one politician who agreed, or to the list of those who did in the window", () => {
    expect(TILES.politiciansAgreed.href({ agreedMp: 7, days: 7 })).toBe(staffHref.politician(7));
    expect(TILES.politiciansAgreed.href({ agreedMp: null, days: 30 })).toBe(
      `${staffHref.politicians}?agreed=30&status=any&sort=asks`,
    );
  });
});

it("gives every tile a list for its window, in the part it names", () => {
  for (const { href, part } of Object.values(TILES)) {
    expect(href({ days: 30, agreedMp: null })).toContain("30");
    expect(href({ days: 30, agreedMp: null }).startsWith(partOf(part).href)).toBe(true);
  }
});

it("lists the tiles with a bar by campaign", () => {
  expect(BY_CAMPAIGN).toEqual(["lettersSent", "politiciansAgreed"]);
});

describe("tilesFor", () => {
  it("gives a group's tiles in order, each whose part the organisation has", () => {
    expect(tilesFor("politicians", PAUSEAI_UK_ORGANISATION)).toEqual([
      "lettersSent",
      "lettersReplied",
      "politiciansAgreed",
    ]);
    const few = { ...ALLIANCE_ORGANISATION, parts: ["supporters/people", "politicians/people"] as const };
    expect(tilesFor("politicians", { ...few, parts: [...few.parts] })).toEqual(["politiciansAgreed"]);
    // Registrations are counted in outreach, and listed among the supporters.
    expect(tilesFor("outreach", { ...few, parts: [...few.parts] })).toEqual(["eventRegistrations"]);
  });
});
