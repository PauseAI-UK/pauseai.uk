import { CAMPAIGN_NAMES } from "@/lib/content/campaigns";
import {
  type CampaignMetric,
  type Count,
  DASHBOARD_SECTIONS,
  type Dashboard,
  type DashboardMetric,
  type DashboardSection,
  isCampaignMetric,
  isSeriesMetric,
  METRIC_LINKS,
  SERIES_POINTS,
  agreedHref,
  countsByGroup,
  SOURCE_GROUPS,
  type SourceGroup,
} from "@/lib/dashboard/dashboard";
import { DASHBOARD_WINDOWS, type DashboardWindow } from "@/lib/time-windows";
import type { Permission } from "@/lib/accounts/permissions";
import { staffDate } from "@/lib/staff-time";
import Grid, { spanClass } from "../ui/Grid";
import Tabs from "../ui/Tabs";
import Sparkline from "./Sparkline";
import StackedBars from "./StackedBars";
import styles from "./StaffDashboard.module.css";
import { Muted } from "@/components/ui/Text";
import StaffLink from "../ui/StaffLink";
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

/** A bar split by campaign under a number, with each campaign's share in the legend. Only for a number some campaign counted. */
function CampaignBar({ counts }: { counts: Record<string, number> }) {
  const parts = CAMPAIGN_NAMES.filter((campaign) => counts[campaign.slug] > 0);
  return (
    <>
      <span className={styles.bar} aria-hidden="true">
        {parts.map((campaign, i) => (
          <span
            key={campaign.slug}
            className={styles.segment}
            data-campaign={i}
            style={{ flexGrow: counts[campaign.slug] }}
          />
        ))}
      </span>
      <span className={styles.legend}>
        {parts.map((campaign, i) => (
          <span key={campaign.slug}>
            <span className={styles.swatch} data-campaign={i} aria-hidden="true" data-beside="lowercase" />{" "}
            {campaign.title} · {counts[campaign.slug]}
          </span>
        ))}
      </span>
    </>
  );
}

/** New supporters in bars by the window, each counted once and split by their earliest source. */
function SourceBars({ dashboard, label }: { dashboard: Dashboard; label: string }) {
  const sources = supportersCopy.supporters.sources;
  const labels: Record<SourceGroup, string> = {
    luma: sources.luma,
    civicrm: sources.civicrm,
    "paper-signup": sources["paper-signup"],
    ...copy.sourceGroups,
  };
  const points = dashboard.supportersBySource;
  return (
    <StackedBars
      name={copy.bySourceName(label, dashboard.days, SERIES_POINTS)}
      parts={(Object.keys(SOURCE_GROUPS) as SourceGroup[]).map((key) => ({ key, label: labels[key] }))}
      bars={points.map((point) => ({
        counts: countsByGroup(point.sources),
        title: copy.seriesPoint(dashboard.days, staffDate(point.from), point.count),
      }))}
      from={staffDate(points[0].from)}
      to={staffDate(dashboard.asOf)}
    />
  );
}

/** A tile: the window's number, what it counts, a bar or a line where the metric has one, and how it moved. The whole tile is a link to its page, where the person may see it. */
function Tile({
  metric,
  dashboard,
  permissions,
}: {
  metric: DashboardMetric;
  dashboard: Dashboard;
  permissions: readonly Permission[];
}) {
  const { permissions: needed, worse } = METRIC_LINKS[metric];
  const href = metric === "politiciansAgreed" ? agreedHref(dashboard) : METRIC_LINKS[metric].href(dashboard.days);
  const count = dashboard.counts[metric];
  const label = copy.metrics[metric](count.current);
  // A bar only when some campaign counted, a line or bars by source only when some window counted; the tile is a third, not a sixth, only to fit one, and half for the bars by source.
  const bar = isCampaignMetric(metric) && Object.values(dashboard.byCampaign[metric]).some((n) => n > 0);
  const series = isSeriesMetric(metric) ? dashboard.series[metric] : [];
  const line = series.some((point) => point.count > 0);
  const bySource = metric === "supportersAdded" && dashboard.supportersBySource.some((point) => point.count > 0);
  const inside = (
    <>
      <span className={styles.number}>{count.current === 0 ? copy.none : count.current}</span>
      <span className={styles.label}>{label}</span>
      {bar && <CampaignBar counts={dashboard.byCampaign[metric as CampaignMetric]} />}
      {line && (
        <Sparkline
          name={copy.series(label, dashboard.days, SERIES_POINTS)}
          values={series.map((point) => point.count)}
          labels={series.map((point) => copy.seriesPoint(dashboard.days, staffDate(point.from), point.count))}
          from={staffDate(series[0].from)}
          to={staffDate(dashboard.asOf)}
        />
      )}
      {bySource && <SourceBars dashboard={dashboard} label={label} />}
      <Change count={count} worse={worse === true} days={dashboard.days} />
    </>
  );
  const linked = needed.every((permission) => permissions.includes(permission));
  return (
    <li className={spanClass(bySource ? 3 : bar || line ? 2 : 1)}>
      {linked ? (
        <StaffLink href={href} className={styles.tile}>
          {inside}
        </StaffLink>
      ) : (
        <div className={styles.tile}>{inside}</div>
      )}
    </li>
  );
}

/** One group of tiles under its heading. */
function Tiles({
  section,
  dashboard,
  permissions,
}: {
  section: DashboardSection;
  dashboard: Dashboard;
  permissions: readonly Permission[];
}) {
  const metrics: readonly DashboardMetric[] = DASHBOARD_SECTIONS[section];
  return (
    <>
      <h2 className={styles.heading}>{shellCopy.nav.sections[section]}</h2>
      <Grid as="ul" label={shellCopy.nav.sections[section]} even>
        {metrics.map((metric) => (
          <Tile key={metric} metric={metric} dashboard={dashboard} permissions={permissions} />
        ))}
      </Grid>
    </>
  );
}

/**
 * The home page's dashboard: the windows as tabs; the window's numbers in
 * three groups, each against the window before.
 */
export default function StaffDashboard({
  dashboard,
  permissions,
}: {
  dashboard: Dashboard;
  permissions: readonly Permission[];
}) {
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
      {(Object.keys(DASHBOARD_SECTIONS) as DashboardSection[]).map((section) => (
        <Tiles key={section} section={section} dashboard={dashboard} permissions={permissions} />
      ))}
    </>
  );
}
