import { describe, expect, it } from "vitest";
import { SUPPORTER_SOURCES } from "@/lib/supporters/supporters";
import { countsByGroup, isCampaignMetric, isSeriesMetric, METRIC_LINKS, SOURCE_GROUPS, agreedHref } from "./dashboard";

describe("the chart of new supporters' parts", () => {
  it("has every source in exactly one, and few enough parts for the chart's seven colours", () => {
    const grouped = Object.values(SOURCE_GROUPS).flat();
    expect([...grouped].sort()).toEqual([...SUPPORTER_SOURCES].sort());
    expect(Object.keys(SOURCE_GROUPS).length).toBeLessThanOrEqual(7);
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

describe("agreedHref", () => {
  it("leads to the one politician who agreed, or to the list of those who did in the window", () => {
    expect(agreedHref({ agreedMp: 7, days: 7 })).toBe("/staff/politicians/people/7");
    expect(agreedHref({ agreedMp: null, days: 30 })).toBe("/staff/politicians/people?agreed=30&status=any&sort=asks");
  });
});

it("gives every tile a list for its window", () => {
  for (const { href } of Object.values(METRIC_LINKS)) expect(href(30)).toContain("30");
});
