import "server-only";
import type { AskKind } from "@/lib/asks/asks";
import type { CampaignKind } from "@/lib/campaign-kinds";
import {
  CAMPAIGN_ANSWERED,
  CAMPAIGN_LETTER_STATE,
  LETTER_STATES,
  type CountedLetterState,
} from "@/lib/letters/copy-states";
import { cache } from "react";
import { FORM_VERSIONS, formVersionAt } from "@/lib/content/pauseai-uk/pauseai-info-form";
import { query } from "@/lib/server/db.server";
import { publishedVersions } from "@/lib/campaigns/campaign-letters.server";
import { letterByStaff } from "./made-campaigns.server";
import { campaignTextDoc } from "./campaign-versions";
import type { MailingDoc } from "@/lib/mailings/doc";

// A campaign is like a mailing, from supporters rather than PauseAI: its list
// and its page's counts, and each version of its text with how many letters
// were written from it.

export type CampaignSummary = {
  slug: string;
  title: string;
  ask: string | null;
  askTitle: string | null;
  askKind: AskKind | null;
  url: string | null;
  /** Which kind of campaign it is (CAMPAIGN_KINDS). */
  kind: CampaignKind;
  /** The staff member who made it on the staff site; null for one of any other kind. */
  createdBy: string | null;
  /** All its letters, and how many are in each state (LETTER_STATES). */
  letters: number;
  states: Record<CountedLetterState, number>;
  /** The politicians who have answered its ask. */
  answered: number;
  /** How many politicians it wrote to, and supporters wrote. */
  politicians: number;
  supporters: number;
  firstAt: Date | null;
  lastAt: Date | null;
};

const SELECT_CAMPAIGNS = `
  SELECT c.slug, c.title, c.ask, a.title AS "askTitle", a.kind AS "askKind", c.url, c.kind, c.created_by AS "createdBy",
    count(l.id)::int AS letters,
    json_build_object(${LETTER_STATES.map((one) => `'${one}', count(l.id) FILTER (WHERE ls.state = '${one}')`).join(", ")}) AS states,
    count(DISTINCT l.notable_person_id) FILTER (WHERE ${CAMPAIGN_ANSWERED})::int AS answered,
    count(DISTINCT l.notable_person_id)::int AS politicians,
    count(DISTINCT f.email_lower)::int AS supporters,
    min(l.created_at) AS "firstAt", max(l.created_at) AS "lastAt"
  FROM campaigns c LEFT JOIN asks a ON a.slug = c.ask LEFT JOIN letters_from_supporters s ON s.campaign = c.slug
    LEFT JOIN letters l ON l.id = s.id LEFT JOIN form_entries f ON f.id = s.entry_id
    LEFT JOIN LATERAL (SELECT ${CAMPAIGN_LETTER_STATE} AS state) ls ON true`;

/** Every campaign, the most recent letter's first, those with none last. */
export async function listCampaignSummaries(): Promise<CampaignSummary[]> {
  return query<CampaignSummary>(
    `${SELECT_CAMPAIGNS} GROUP BY c.org_id, c.slug, a.title, a.kind ORDER BY max(l.created_at) DESC NULLS LAST, c.slug`,
  );
}

/** One campaign's counts, or undefined for none. */
export const getCampaignSummary = cache(async function getCampaignSummary(
  slug: string,
): Promise<CampaignSummary | undefined> {
  const [campaign] = await query<CampaignSummary>(
    `${SELECT_CAMPAIGNS} WHERE c.slug = $1 GROUP BY c.org_id, c.slug, a.title, a.kind`,
    [slug],
  );
  return campaign;
});

/**
 * A version of a campaign's letter, with how many letters were written
 * from it. `body` is none for the letters from before staff could edit
 * the letter, each of which keeps its own draft.
 */
export type CampaignVersion = {
  key: string;
  from: Date | null;
  by: string | null;
  letters: number;
  subject: string;
  body: MailingDoc | null;
};

/**
 * A campaign's versions, newest first, and how many of its letters changed
 * the wording. A campaign whose letter staff write, in the code or made by
 * them, has the versions they published, then any letters from before
 * them; one from pauseai.info's old form, its form's versions, counted from
 * its letters' dates.
 */
export async function campaignVersions(slug: string): Promise<{ versions: CampaignVersion[]; changed: number }> {
  const rows = await query<{ at: Date; own: number | null }>(
    `SELECT l.created_at AS at, s.own_words AS own FROM letters_from_supporters s JOIN letters l USING (id) WHERE s.campaign = $1`,
    [slug],
  );
  const changed = rows.filter(({ own }) => (own ?? 0) > 0).length;
  if (await letterByStaff(slug)) {
    const { versions, before } = await publishedVersions(slug);
    const published = versions.map((version) => ({
      key: String(version.id),
      from: version.publishedAt,
      by: version.publishedBy,
      letters: version.letters,
      subject: version.subject,
      body: version.body,
    }));
    const earlier =
      before > 0 ? [{ key: "before", from: null, by: null, letters: before, subject: "", body: null }] : [];
    return { versions: [...published, ...earlier], changed };
  }
  const counted = new Map<string, number>();
  for (const { at } of rows) {
    const { commit } = formVersionAt(at);
    counted.set(commit, (counted.get(commit) ?? 0) + 1);
  }
  const versions = FORM_VERSIONS.filter((version) => counted.has(version.commit))
    .map((version) => ({
      key: version.commit,
      from: new Date(version.committedAt),
      by: null,
      letters: counted.get(version.commit)!,
      subject: version.subject,
      body: campaignTextDoc(version.text),
    }))
    .reverse();
  return { versions, changed };
}
