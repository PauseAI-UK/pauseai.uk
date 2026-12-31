import { staffHref } from "@/lib/staff-links";
import type { DashboardWindow } from "@/lib/time-windows";
import { hasPart, type Organisation } from "@/lib/organisations";
import type { StaffPartId, StaffSectionId } from "@/lib/staff-sections";
import type { SupporterSource } from "@/lib/supporters/supporters";
import {
  CONFERENCE_FORMS,
  MARCH_FORMS,
  MARCH_INTEREST_FORMS,
  OPEN_LETTER_FORMS,
  WHATSAPP_FORMS,
} from "@/lib/supporters/forms";

// The staff home's dashboard: what needs a person, and what happened in
// the window against the window before. Each group of tiles loads its own
// numbers, as does what needs a person (lib/dashboard/*.server.ts); the
// page puts them together, and StaffDashboard shows them.

/** How many windows a sparkline or a chart of bars shows, the current one last. */
export const SERIES_POINTS = 8;

/** The groups of tiles, in the sidebar's order and under its sections' names. */
export const DASHBOARD_SECTIONS = [
  "supporters",
  "politicians",
  "outreach",
] as const satisfies readonly StaffSectionId[];
export type DashboardSection = (typeof DASHBOARD_SECTIONS)[number];

/** What a tile is. */
type TileFacts = {
  /** The group it's drawn in, whose loader counts its number (lib/dashboard/<group>.server.ts, events' for outreach). */
  section: DashboardSection;
  /** The part of the staff site its page is in: an organisation without the part has no such tile (hasPart()). */
  part: StaffPartId;
  /** Where it leads: the page that lists exactly what it counts in the window. */
  href: (dashboard: Pick<Dashboard, "days" | "agreedMp">) => string;
  /** Its number is bad when it rises, so its change is coloured the other way round. */
  worse: boolean;
  /**
   * What it draws under its number: a bar split by campaign, a sparkline
   * of the windows before, bars of new supporters by source, or nothing.
   */
  chart: "campaign" | "line" | "sources" | null;
};

/** Each tile, in its group's order. */
export const TILES = {
  supportersAdded: {
    section: "supporters",
    part: "supporters/people",
    href: ({ days }) => `${staffHref.supporters}?first=${days}&sort=first&dir=desc`,
    worse: false,
    chart: "sources",
  },
  unsubscribes: {
    section: "supporters",
    part: "supporters/people",
    href: ({ days }) => `${staffHref.supporters}?unsubscribed=${days}`,
    worse: true,
    chart: null,
  },
  lettersSent: {
    section: "politicians",
    part: "politicians/correspondence",
    href: ({ days }) => `${staffHref.correspondence}?type=campaign&sent=${days}`,
    worse: false,
    chart: "campaign",
  },
  lettersReplied: {
    section: "politicians",
    part: "politicians/correspondence",
    href: ({ days }) => `${staffHref.correspondence}?type=campaign&type=mailing&replied=${days}`,
    worse: false,
    chart: null,
  },
  // The page of the one politician who agreed in the window, or the list of those who did.
  politiciansAgreed: {
    section: "politicians",
    part: "politicians/people",
    href: ({ agreedMp, days }) =>
      agreedMp !== null
        ? staffHref.politician(agreedMp)
        : `${staffHref.politicians}?agreed=${days}&status=any&sort=asks`,
    worse: false,
    chart: "campaign",
  },
  eventRegistrations: {
    section: "outreach",
    part: "supporters/people",
    href: ({ days }) => `${staffHref.supporters}?registered=${days}`,
    worse: false,
    chart: "line",
  },
  eventsHeld: {
    section: "outreach",
    part: "outreach/events",
    href: ({ days }) => `${staffHref.events}?when=past&held=${days}`,
    worse: false,
    chart: null,
  },
} as const satisfies Record<string, TileFacts>;

type Tiles = typeof TILES;
export type DashboardMetric = keyof Tiles;
/** The metrics of one group of tiles. */
export type SectionMetric<S extends DashboardSection> = {
  [M in DashboardMetric]: Tiles[M]["section"] extends S ? M : never;
}[DashboardMetric];
/** The metrics shown with a bar by campaign under the number. */
export type CampaignMetric = {
  [M in DashboardMetric]: Tiles[M]["chart"] extends "campaign" ? M : never;
}[DashboardMetric];
/** The metrics shown with a sparkline: counts that move and mean something. */
export type SeriesMetric = { [M in DashboardMetric]: Tiles[M]["chart"] extends "line" ? M : never }[DashboardMetric];

const METRICS = Object.keys(TILES) as DashboardMetric[];

export function isCampaignMetric(metric: DashboardMetric): metric is CampaignMetric {
  return TILES[metric].chart === "campaign";
}

export function isSeriesMetric(metric: DashboardMetric): metric is SeriesMetric {
  return TILES[metric].chart === "line";
}

/** The metrics with a bar by campaign, in their tiles' order. */
export const BY_CAMPAIGN: readonly CampaignMetric[] = METRICS.filter(isCampaignMetric);

/**
 * The tiles of `section` an organisation has, in order: each whose part it
 * has. Every staff member sees them, as stats, whatever parts they can
 * open, so a tile may lead to a page they can't.
 */
export function tilesFor(section: DashboardSection, organisation: Organisation): DashboardMetric[] {
  return METRICS.filter((metric) => TILES[metric].section === section && hasPart(organisation, TILES[metric].part));
}

/** One metric: how many in the window, and how many in the window before it. */
export type Count = { current: number; previous: number };

/** One point of a sparkline: the count in a window starting at `from`. */
export type SeriesPoint = { from: Date; count: number };

/**
 * One bar of new supporters: those first seen in a window starting at
 * `from`, each under their earliest source. Partial, as a source with no one
 * new in the window has no count, which the bar and countsByGroup() read as 0.
 */
export type SourcePoint = SeriesPoint & { sources: Partial<Record<SupporterSource, number>> };

/**
 * The chart of new supporters' parts, bottom up, each the sources it adds
 * together: every letter to an MP is one part, as are the marches,
 * WhatsApp and the conferences, and those who asked to be told of a march
 * nearby are a part of their own, so there are few enough parts for each to
 * have its own colour (StackedBars.module.css). A new part goes last, so
 * the others keep their colours.
 * Every source is in exactly one.
 */
export const SOURCE_GROUPS = {
  luma: ["luma"],
  civicrm: ["civicrm"],
  letters: ["email-your-mp", "web-form", "web-form-before-box"],
  marches: MARCH_FORMS,
  "paper-signup": ["paper-signup"],
  whatsapp: WHATSAPP_FORMS,
  conferences: CONFERENCE_FORMS,
  "bulk-upload": ["bulk-upload"],
  "march-interest": MARCH_INTEREST_FORMS,
  "open-letters": OPEN_LETTER_FORMS,
} as const satisfies Record<string, readonly SupporterSource[]>;
export type SourceGroup = keyof typeof SOURCE_GROUPS;

/**
 * A bar's counts by source, added up into the chart's parts. Partial, with
 * none for a part it has none of, so the bar draws no piece of it.
 */
export function countsByGroup(sources: SourcePoint["sources"]): Partial<Record<SourceGroup, number>> {
  const counts: Partial<Record<SourceGroup, number>> = {};
  for (const [group, members] of Object.entries(SOURCE_GROUPS) as [SourceGroup, readonly SupporterSource[]][]) {
    const sum = members.reduce((total, source) => total + (sources[source] ?? 0), 0);
    if (sum > 0) counts[group] = sum;
  }
  return counts;
}

/** One campaign's part of a tile's number: its slug, its title, and how many it counted. */
export type CampaignCount = { slug: string; title: string; count: number };

export type Dashboard = {
  /** The window's length in days. */
  days: DashboardWindow;
  /** When the dashboard was drawn. */
  asOf: Date;
  /** The start of the window. */
  since: Date;
  counts: Record<DashboardMetric, Count>;
  /** The window's count by campaign, for the tiles with a bar. */
  byCampaign: Record<CampaignMetric, CampaignCount[]>;
  /** The politician who agreed in the window, when only one did, for any number of asks. */
  agreedMp: number | null;
  /** SERIES_POINTS windows of `days`, oldest first, the current one last, for the tiles with a sparkline. */
  series: Record<SeriesMetric, SeriesPoint[]>;
  /** SERIES_POINTS windows of `days`, oldest first, the current one last, of new supporters by their earliest source. */
  supportersBySource: SourcePoint[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** What the tiles count over: the window's length, its end (now) and start, and the start of the window before. */
export type Span = { days: DashboardWindow; until: Date; since: Date; before: Date };

/** The window of `days` ending `at`, and the one before it. */
export function spanOf(days: DashboardWindow, at: Date): Span {
  return {
    days,
    until: at,
    since: new Date(at.getTime() - days * DAY_MS),
    before: new Date(at.getTime() - 2 * days * DAY_MS),
  };
}

/** The supporters' tiles' numbers (lib/dashboard/supporters.server.ts). */
export type SupportersTiles = Pick<Dashboard, "supportersBySource"> & {
  counts: Record<SectionMetric<"supporters">, Count>;
};
/** The politicians' tiles' numbers (lib/dashboard/politicians.server.ts). */
export type PoliticiansTiles = Pick<Dashboard, "byCampaign" | "agreedMp"> & {
  counts: Record<SectionMetric<"politicians">, Count>;
};
/** The events' tiles' numbers (lib/dashboard/events.server.ts). */
export type EventsTiles = Pick<Dashboard, "series"> & { counts: Record<SectionMetric<"outreach">, Count> };

/** The dashboard over `span`, from each group of tiles' numbers. */
export function dashboardOf(
  span: Span,
  {
    supporters,
    politicians,
    events,
  }: { supporters: SupportersTiles; politicians: PoliticiansTiles; events: EventsTiles },
): Dashboard {
  return {
    days: span.days,
    asOf: span.until,
    since: span.since,
    counts: { ...supporters.counts, ...politicians.counts, ...events.counts },
    byCampaign: politicians.byCampaign,
    agreedMp: politicians.agreedMp,
    series: events.series,
    supportersBySource: supporters.supportersBySource,
  };
}
