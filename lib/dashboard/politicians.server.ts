import "server-only";
import { AGREED_STATUSES } from "@/lib/asks/asks";
import { kindsWith } from "@/lib/campaign-kinds";
import { query } from "@/lib/server/db.server";
import {
  BY_CAMPAIGN,
  type CampaignCount,
  type CampaignMetric,
  type PoliticiansTiles,
  type SectionMetric,
  type Span,
} from "./dashboard";
import { windowCounts, type MetricSource } from "./counts.server";

// The politicians' tiles: supporters' letters sent and answered, and the
// politicians who agreed to an ask, each by campaign where it has a bar,
// leaving test MPs out.

/** Letters, statuses and their politician, so test MPs can be left out. */
const LETTERS = "letters l JOIN politicians p ON p.id = l.notable_person_id";
const STATUSES = "ask_statuses s JOIN politicians p ON p.id = s.notable_person_id";
/** The kinds of campaign with a page on the site, as SQL. */
const ON_SITE = kindsWith("sitePage")
  .map((kind) => `'${kind}'`)
  .join(", ");
/** The answers that agree to an ask, as SQL. */
const AGREED = AGREED_STATUSES.map((status) => `'${status}'`).join(", ");

const SOURCES: Record<SectionMetric<"politicians">, MetricSource> = {
  lettersSent: {
    from: `${LETTERS} WHERE l.kind = 'supporter' AND l.sent_at IS NOT NULL AND NOT p.is_test`,
    at: "l.sent_at",
  },
  lettersReplied: { from: `${LETTERS} WHERE l.replied_at IS NOT NULL AND NOT p.is_test`, at: "l.replied_at" },
  // Not Airtable's: it records answers from before the site, with no date.
  politiciansAgreed: {
    from: `${STATUSES} WHERE s.status IN (${AGREED}) AND s.updated_by <> 'airtable' AND NOT p.is_test`,
    at: "s.updated_at",
    count: "DISTINCT p.id",
  },
};

/**
 * A breakdown by campaign: the rows, and the campaign each is counted
 * under, as SQL: a supporter's letter's campaign; an answer's, the campaign
 * that makes its ask, one with a page on the site first, so an answer
 * to an ask no campaign makes is in no part.
 */
const CAMPAIGN_SOURCES: Record<CampaignMetric, { from: string; at: string; campaign: string }> = {
  lettersSent: {
    from: `${LETTERS} JOIN letters_from_supporters sl ON sl.id = l.id WHERE l.sent_at IS NOT NULL AND NOT p.is_test`,
    at: "l.sent_at",
    campaign: "sl.campaign",
  },
  politiciansAgreed: {
    from: SOURCES.politiciansAgreed.from,
    at: SOURCES.politiciansAgreed.at,
    campaign: `(SELECT c.slug FROM campaigns c WHERE c.ask = s.ask
      ORDER BY c.kind IN (${ON_SITE}) DESC, c.created_at NULLS FIRST, c.slug LIMIT 1)`,
  },
};

/** The window's count by campaign, each with its title, the most first. */
async function byCampaign(metric: CampaignMetric, { since, until }: Span): Promise<CampaignCount[]> {
  const { from, at, campaign } = CAMPAIGN_SOURCES[metric];
  return query<CampaignCount>(
    `SELECT c.slug, c.title, sum(counted.count)::int AS count
     FROM (SELECT ${campaign} AS campaign, count(*) AS count FROM ${from} AND ${at} >= $1 AND ${at} <= $2 GROUP BY 1) counted
       JOIN campaigns c ON c.slug = counted.campaign
     GROUP BY c.org_id, c.slug ORDER BY count DESC, c.title COLLATE english, c.slug`,
    [since, until],
  );
}

/** The politician who agreed in the window, if only one did. */
async function agreedMp({ since, until }: Span): Promise<number | null> {
  const { from, at } = SOURCES.politiciansAgreed;
  const rows = await query<{ id: number }>(
    `SELECT DISTINCT p.id::int AS id FROM ${from} AND ${at} >= $1 AND ${at} <= $2 LIMIT 2`,
    [since, until],
  );
  return rows.length === 1 ? rows[0].id : null;
}

/** The politicians' tiles over `span`. */
export async function politiciansTiles(span: Span): Promise<PoliticiansTiles> {
  const [counts, [letterCampaigns, signedCampaigns], signer] = await Promise.all([
    windowCounts(SOURCES, span),
    Promise.all(BY_CAMPAIGN.map((metric) => byCampaign(metric, span))),
    agreedMp(span),
  ]);
  return { counts, byCampaign: { lettersSent: letterCampaigns, politiciansAgreed: signedCampaigns }, agreedMp: signer };
}
