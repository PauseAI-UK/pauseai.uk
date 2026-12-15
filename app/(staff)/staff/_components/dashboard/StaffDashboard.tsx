import type { Organisation } from "@/lib/organisations";
import type { Permission } from "@/lib/staff-sections";
import {
  type CampaignCount,
  type Count,
  DASHBOARD_SECTIONS,
  type Dashboard,
  type DashboardMetric,
  type DashboardSection,
  isCampaignMetric,
  isSeriesMetric,
  SERIES_POINTS,
  TILES,
  countsByGroup,
  SOURCE_GROUPS,
  type SourceGroup,
  tilesFor,
} from "@/lib/dashboard/dashboard";
import { DASHBOARD_WINDOWS, type DashboardWindow } from "@/lib/time-windows";
import { staffDate } from "@/lib/staff-time";
import Grid, { spanClass } from "../ui/Grid";
import Tabs from "../ui/Tabs";
import Sparkline from "./Sparkline";
import StackedBars from "./StackedBars";
import styles from "./StaffDashboard.module.css";
import { Muted } from "@/components/ui/Text";
import StaffLink from "../ui/StaffLink";
import Empty from "../ui/Empty";
import { shellCopy } from "../shell/copy";
import { supportersCopy } from "../supporters/copy";
import { dashboardCopy } from "./copy";

const copy = dashboardCopy.home.dashboard;

/** The window against the one before: up or down by how many, green when that's good and red when it's bad, or the same. */
function Change({ count, worse, days }: { count: Count; worse: boolean; days: DashboardWindow }) {
  const by = count.current - count.previous;
  if (by === 0) return <Muted>{copy.change.same(days)}</Muted>;
  const good = by > 0 !== worse;
  return (
    <span className={good ? styles.good : styles.bad}>
      {by > 0 ? copy.change.up(by, days) : copy.change.down(-by, days)}
    </span>
  );
}

/** The most parts a bar has, each in a colour of its own (StaffDashboard.module.css). */
const BAR_PARTS = 3;

/**
 * A bar's parts, the most first: every campaign it counted, or with more
 * than BAR_PARTS, the first few and the rest together as one, so the parts
 * add up to the bar's whole.
 */
export function barParts(counts: readonly CampaignCount[]): CampaignCount[] {
  if (counts.length <= BAR_PARTS) return [...counts];
  const rest = counts.slice(BAR_PARTS - 1);
  return [
    ...counts.slice(0, BAR_PARTS - 1),
    { slug: "", title: copy.otherCampaigns(rest.length), count: rest.reduce((sum, part) => sum + part.count, 0) },
  ];
}

/** A bar split by campaign under a number, with each campaign's share in the legend. Only for a number some campaign counted. */
function CampaignBar({ counts }: { counts: readonly CampaignCount[] }) {
  const parts = barParts(counts);
  return (
    <>
      <span className={styles.bar} aria-hidden="true">
        {parts.map((part, i) => (
          <span key={part.slug} className={styles.segment} data-campaign={i} style={{ flexGrow: part.count }} />
        ))}
      </span>
      <span className={styles.legend}>
        {parts.map((part, i) => (
          <span key={part.slug}>
            <span className={styles.swatch} data-campaign={i} aria-hidden="true" data-beside="lowercase" /> {part.title}{" "}
            · {part.count}
          </span>
        ))}
      </span>
    </>
  );
}

/** New supporters in bars by the window, each counted once and split by their earliest source. */
function SourceBars({
  dashboard,
  label,
  organisation,
}: {
  dashboard: Dashboard;
  label: string;
  organisation: Organisation;
}) {
  const sources = supportersCopy.supporters.sources;
  const labels: Record<SourceGroup, string> = {
    luma: sources.luma,
    civicrm: sources.civicrm,
    "paper-signup": sources["paper-signup"],
    "bulk-upload": sources["bulk-upload"],
    ...copy.sourceGroups,
  };
  const points = dashboard.supportersBySource;
  return (
    <StackedBars
      name={copy.bySourceName(label, dashboard.days, SERIES_POINTS)}
      parts={(Object.keys(SOURCE_GROUPS) as SourceGroup[]).map((key) => ({ key, label: labels[key] }))}
      bars={points.map((point) => ({
        counts: countsByGroup(point.sources),
        title: copy.seriesPoint(dashboard.days, staffDate(point.from, organisation), point.count),
      }))}
      from={staffDate(points[0].from, organisation)}
      to={staffDate(dashboard.asOf, organisation)}
    />
  );
}

/** A tile: the window's number, what it counts, a bar or a line where the metric has one, and how it moved. The whole tile is a link to its page. */
function Tile({
  metric,
  dashboard,
  organisation,
}: {
  metric: DashboardMetric;
  dashboard: Dashboard;
  organisation: Organisation;
}) {
  const { worse, href: hrefOf, chart } = TILES[metric];
  const href = hrefOf(dashboard);
  const count = dashboard.counts[metric];
  const label = copy.metrics[metric](count.current);
  // A bar only when some campaign counted, a line or bars by source only when some window counted; the tile is a third, not a sixth, only to fit one, and half for the bars by source.
  const parts = isCampaignMetric(metric) ? dashboard.byCampaign[metric] : [];
  const bar = parts.length > 0;
  const series = isSeriesMetric(metric) ? dashboard.series[metric] : [];
  const line = series.some((point) => point.count > 0);
  const bySource = chart === "sources" && dashboard.supportersBySource.some((point) => point.count > 0);
  const inside = (
    <>
      <span className={styles.number}>{count.current === 0 ? copy.none : count.current}</span>
      <span className={styles.label}>{label}</span>
      {bar && <CampaignBar counts={parts} />}
      {line && (
        <Sparkline
          name={copy.series(label, dashboard.days, SERIES_POINTS)}
          values={series.map((point) => point.count)}
          labels={series.map((point) =>
            copy.seriesPoint(dashboard.days, staffDate(point.from, organisation), point.count),
          )}
          from={staffDate(series[0].from, organisation)}
          to={staffDate(dashboard.asOf, organisation)}
        />
      )}
      {bySource && <SourceBars organisation={organisation} dashboard={dashboard} label={label} />}
      <Change count={count} worse={worse} days={dashboard.days} />
    </>
  );
  return (
    <li className={spanClass(bySource ? 3 : bar || line ? 2 : 1)}>
      <StaffLink href={href} className={styles.tile}>
        {inside}
      </StaffLink>
    </li>
  );
}

/** One group of tiles under its heading: those given, which someone may open. */
function Tiles({
  section,
  metrics,
  dashboard,
  organisation,
}: {
  section: DashboardSection;
  metrics: readonly DashboardMetric[];
  dashboard: Dashboard;
  organisation: Organisation;
}) {
  return (
    <>
      <h2 className={styles.heading}>{shellCopy.nav.sections[section]}</h2>
      <Grid as="ul" label={shellCopy.nav.sections[section]} even>
        {metrics.map((metric) => (
          <Tile organisation={organisation} key={metric} metric={metric} dashboard={dashboard} />
        ))}
      </Grid>
    </>
  );
}

/**
 * The home page's dashboard: the windows as tabs; the window's numbers,
 * each against the window before, in a group for each section, of the
 * tiles whose parts `permissions` open (tilesFor()), and no group with
 * none. Those are at the organisation (permissionsAt()), so they open only
 * parts it has. With no tile at all, it says so, and has no tabs.
 */
export default function StaffDashboard({
  dashboard,
  organisation,
  permissions,
}: {
  dashboard: Dashboard;
  organisation: Organisation;
  permissions: readonly Permission[];
}) {
  const sections = DASHBOARD_SECTIONS.map((section) => ({ section, metrics: tilesFor(section, permissions) })).filter(
    ({ metrics }) => metrics.length > 0,
  );
  if (sections.length === 0) return <Empty>{copy.noTiles}</Empty>;
  return (
    <>
      <Tabs
        label={copy.windows}
        current={String(dashboard.days)}
        tabs={DASHBOARD_WINDOWS.map((days) => ({
          key: String(days),
          label: copy.window(days),
          href: days === DASHBOARD_WINDOWS[0] ? "/staff" : `/staff?days=${days}`,
        }))}
      />
      {sections.map(({ section, metrics }) => (
        <Tiles organisation={organisation} key={section} section={section} metrics={metrics} dashboard={dashboard} />
      ))}
    </>
  );
}
