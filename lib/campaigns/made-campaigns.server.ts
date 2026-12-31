import "server-only";
import { watch } from "@/lib/notifications/watchers.server";
import { cache } from "react";
import { kindHas, kindsWith, MADE_BY_STAFF, type CampaignKind } from "@/lib/campaign-kinds";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import { campaigns, type Campaign } from "@/lib/content/pauseai-uk/email-your-mp";
import { campaignOf, type CampaignRow } from "./email-your-mp";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";

// The campaigns with a page on the site, as their pages and the form take
// them, and the campaigns staff make on the staff site (CAMPAIGN_KINDS,
// lib/campaign-kinds.ts): each its title over the form at /campaigns/<slug>,
// with no words or attachments of its own, and its letter in
// campaign_letters, written as any campaign's is. Never in the order the
// site moves people on in, which is the code's. Each one made, changed or
// deleted is logged.

/** A campaign's row, with its ask's kind, as campaignOf() takes it. */
const CAMPAIGN_ROWS = `SELECT c.slug, c.title, c.ask, a.kind AS "askKind", c.kind
  FROM campaigns c LEFT JOIN asks a ON a.slug = c.ask`;

/** The campaigns in the order the site moves people on in, the code's order (lib/content/pauseai-uk/email-your-mp.ts). */
async function moveOrder(): Promise<CampaignRow[]> {
  const rows = await query<CampaignRow>(`${CAMPAIGN_ROWS} WHERE c.kind = ANY($1)`, [kindsWith("movesOn")]);
  return campaigns.flatMap((code) => rows.filter((row) => row.slug === code.slug));
}

/**
 * A campaign with a page on the site, as its pages and the form take it,
 * from its row and what the code says of it; undefined for one with no page,
 * such as pauseai.info's old ones, and any other slug. Once a request.
 */
export const siteCampaign = cache(async function siteCampaign(slug: string): Promise<Campaign | undefined> {
  const [row] = await query<CampaignRow>(`${CAMPAIGN_ROWS} WHERE c.slug = $1 AND c.kind = ANY($2)`, [
    slug,
    kindsWith("sitePage"),
  ]);
  return row && campaignOf(row, await moveOrder());
});

/**
 * The ask of a launched campaign for something to sign: one with a page on
 * the site, a published letter and an ask of the `letter` kind. Undefined for
 * any other slug, such as a campaign staff are still preparing.
 */
export async function launchedLetterAsk(slug: string): Promise<string | undefined> {
  const [row] = await query<{ ask: string }>(
    `SELECT c.ask FROM campaigns c JOIN asks a ON a.slug = c.ask
     WHERE c.slug = $1 AND c.kind = ANY($2) AND a.kind = 'letter'
       AND EXISTS (SELECT 1 FROM campaign_letters l WHERE l.campaign = c.slug AND l.published_at IS NOT NULL)`,
    [slug, kindsWith("sitePage")],
  );
  return row?.ask;
}

/** The address of a campaign's page on the site (siteCampaign); undefined for a slug with none. */
export async function siteCampaignPath(slug: string): Promise<string | undefined> {
  const campaign = await siteCampaign(slug);
  return campaign && campaignPath(campaign);
}

/** Whether staff write campaign `slug`'s letter: false for pauseai.info's old ones, and any other slug. */
export async function letterByStaff(slug: string, db?: Queryable): Promise<boolean> {
  const [row] = await query<{ kind: CampaignKind }>("SELECT kind FROM campaigns WHERE slug = $1", [slug], db);
  return row !== undefined && kindHas(row.kind, "letterByStaff");
}

/** What staff give a campaign they make, and can change after: its title, and the ask it puts. */
export type CampaignFields = { title: string; ask: string | null };

/** How many letters supporters have written for the campaign: once there's one, its ask is fixed and it stays. */
async function lettersFor(slug: string, db?: Queryable): Promise<number> {
  const [{ letters }] = await query<{ letters: number }>(
    "SELECT count(*)::int AS letters FROM letters_from_supporters WHERE campaign = $1",
    [slug],
    db,
  );
  return letters;
}

/** A campaign staff made, to change or delete, with whether its ask can change and it can be deleted. */
export type EditableCampaign = CampaignFields & { slug: string; askFixed: boolean; deletable: boolean };

/** A campaign staff made, as its form edits it; undefined for any other. */
export async function campaignToEdit(slug: string): Promise<EditableCampaign | undefined> {
  const [made] = await query<CampaignFields>("SELECT title, ask FROM campaigns WHERE slug = $1 AND kind = ANY($2)", [
    slug,
    kindsWith("editable"),
  ]);
  if (!made) return undefined;
  const letters = await lettersFor(slug);
  return { slug, ...made, askFixed: letters > 0, deletable: letters === 0 };
}

/**
 * Makes a campaign by `by` with `slug`, which staff typed and isCampaignSlug
 * has passed, so no page in the code has it. Refused when a campaign has it
 * already. Logs it.
 */
export async function createCampaign(
  slug: string,
  fields: CampaignFields,
  by: string,
): Promise<{ saved: true } | { saved: false; reason: "slug-taken" }> {
  return transaction(async (db) => {
    const [made] = await query(
      `INSERT INTO campaigns (slug, title, ask, kind, created_by, created_at) VALUES ($1, $2, $3, $4, $5, now())
       ON CONFLICT (org_id, slug) DO NOTHING RETURNING slug`,
      [slug, fields.title, fields.ask, MADE_BY_STAFF, by],
      db,
    );
    if (!made) return { saved: false, reason: "slug-taken" };
    await logChange(by, "add campaign", { slug, ...fields }, db);
    await watch({ campaign: slug }, by, "created", db);
    return { saved: true };
  });
}

/**
 * Changes a campaign staff made, as `by`, but for its slug, which links
 * already sent use; not its ask once letters have been written for it. Logs it.
 */
export async function editCampaign(
  slug: string,
  fields: CampaignFields,
  by: string,
): Promise<{ saved: true } | { saved: false; reason: "gone" | "ask-fixed" }> {
  return transaction(async (db) => {
    const [row] = await query<{ ask: string | null }>(
      "SELECT ask FROM campaigns WHERE slug = $1 AND kind = ANY($2) FOR UPDATE",
      [slug, kindsWith("editable")],
      db,
    );
    if (!row) return { saved: false, reason: "gone" };
    if (row.ask !== fields.ask && (await lettersFor(slug, db)) > 0) return { saved: false, reason: "ask-fixed" };
    await query("UPDATE campaigns SET title = $2, ask = $3 WHERE slug = $1", [slug, fields.title, fields.ask], db);
    await logChange(by, "edit campaign", { slug, ...fields }, db);
    return { saved: true };
  });
}

/** Deletes a campaign staff made, and its letter's versions, as `by`, while no letters have been written for it. Logs it. */
export async function deleteCampaign(
  slug: string,
  by: string,
): Promise<{ saved: true } | { saved: false; reason: "gone" | "in-use" }> {
  return transaction(async (db) => {
    const [row] = await query<CampaignFields>(
      "SELECT title, ask FROM campaigns WHERE slug = $1 AND kind = ANY($2) FOR UPDATE",
      [slug, kindsWith("editable")],
      db,
    );
    if (!row) return { saved: false, reason: "gone" };
    if ((await lettersFor(slug, db)) > 0) return { saved: false, reason: "in-use" };
    await query("DELETE FROM campaigns WHERE slug = $1", [slug], db);
    await logChange(by, "delete campaign", { slug, ...row }, db);
    return { saved: true };
  });
}
