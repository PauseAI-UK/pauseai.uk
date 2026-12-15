import { exampleCampaignRows as exampleCampaigns } from "@/lib/content/pauseai-uk/campaigns.examples";
import type { CampaignCount, Dashboard, SeriesPoint, SourcePoint } from "@/lib/dashboard/dashboard";

const [pm, bill] = exampleCampaigns;

/** A campaign's part of a tile's number. */
const part = ({ slug, title }: { slug: string; title: string }, count: number): CampaignCount => ({
  slug,
  title,
  count,
});

/** Counts as a sparkline's points, windows of `days`, the last ending at the example's `asOf`. */
function windows(counts: number[], days = 7): SeriesPoint[] {
  return counts.map((count, i) => ({
    from: new Date(Date.UTC(2026, 9, 21, 12) - (counts.length - i) * days * 24 * 60 * 60 * 1000),
    count,
  }));
}

/** Counts as bars of new supporters, windows of `days`: each mostly from Luma, some members, a few who first wrote to their MP. */
function bySource(counts: number[], days = 7): SourcePoint[] {
  return windows(counts, days).map((point) => {
    const member = Math.floor(point.count / 4);
    const letter = Math.floor(point.count / 10);
    return {
      ...point,
      sources: point.count ? { luma: point.count - member - letter, civicrm: member, "email-your-mp": letter } : {},
    };
  });
}

/**
 * A busy week with something waiting of each kind: a held MP import, an MP
 * whose address is blocked, and a failed import. Every tile has a number,
 * up or down on the week before.
 */
export const exampleDashboard: Dashboard = {
  days: 7,
  asOf: new Date("2026-10-21T12:00:00.000Z"),
  since: new Date("2026-10-14T12:00:00.000Z"),
  counts: {
    lettersSent: { current: 12, previous: 8 },
    lettersReplied: { current: 3, previous: 5 },
    politiciansAgreed: { current: 5, previous: 3 },
    eventRegistrations: { current: 277, previous: 498 },
    eventsHeld: { current: 9, previous: 6 },
    supportersAdded: { current: 176, previous: 437 },
    unsubscribes: { current: 1, previous: 3 },
  },
  byCampaign: {
    lettersSent: [part(pm, 9), part(bill, 3)],
    politiciansAgreed: [part(pm, 3), part(bill, 2)],
  },
  agreedMp: null,
  series: {
    eventRegistrations: windows([70, 105, 376, 144, 220, 338, 498, 277]),
  },
  supportersBySource: bySource([37, 57, 168, 58, 157, 223, 437, 176]),
};

/** A quiet month: nothing waiting, nothing counted but a few registrations. */
export const exampleQuietDashboard: Dashboard = {
  days: 30,
  asOf: exampleDashboard.asOf,
  since: new Date("2026-09-21T12:00:00.000Z"),
  counts: {
    lettersSent: { current: 0, previous: 0 },
    lettersReplied: { current: 0, previous: 1 },
    politiciansAgreed: { current: 0, previous: 0 },
    eventRegistrations: { current: 4, previous: 4 },
    eventsHeld: { current: 1, previous: 0 },
    supportersAdded: { current: 0, previous: 2 },
    unsubscribes: { current: 0, previous: 0 },
  },
  byCampaign: { lettersSent: [], politiciansAgreed: [] },
  agreedMp: null,
  series: {
    eventRegistrations: windows([0, 2, 0, 1, 3, 0, 4, 4], 30),
  },
  supportersBySource: bySource([0, 0, 0, 0, 0, 0, 2, 0], 30),
};

/**
 * Letters in more campaigns than a bar has colours for: the code's two and
 * three staff made, the last two of which share the bar's last part.
 */
export const exampleManyCampaigns: CampaignCount[] = [
  part(pm, 9),
  { slug: "stop-the-race", title: "Stop the race", count: 4 },
  part(bill, 3),
  { slug: "fund-the-institute", title: "Fund the institute", count: 2 },
  { slug: "ask-about-chips", title: "Ask about chips", count: 1 },
];

/** Every part of the staff site, as an admin who may open all of it has them. */
export const EVERY_PART = ["supporters", "politicians", "outreach", "admin"] as const;
