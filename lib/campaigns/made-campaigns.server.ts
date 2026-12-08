import "server-only";
import { watch } from "@/lib/email/watchers.server";
import { cache } from "react";
import type { Campaign } from "@/lib/content/email-your-mp";
import { CAMPAIGN_NAMES, campaignPath } from "@/lib/content/campaigns";
import { campaignBySlug } from "@/lib/content/email-your-mp";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction, type Queryable } from "@/lib/server/db.server";

// The campaigns staff make on the staff site, with no code (`created_by` in
// campaigns): each its title over the form at /campaigns/<slug>, with no
// words or attachments of its own, and its letter in campaign_letters,
// written as any campaign's is. Never in the order the site moves people on
// in, which is the code's. Each one made, changed or deleted is logged.

/** A campaign staff made, as the site's pages and the form take it; undefined for any other. Once a request. */
export const madeCampaign = cache(async function madeCampaign(slug: string): Promise<Campaign | undefined> {
  const [row] = await query<{ slug: string; title: string; ask: string | null }>(
    "SELECT slug, title, ask FROM campaigns WHERE slug = $1 AND created_by IS NOT NULL",
    [slug],
  );
  return row && { slug: row.slug, title: row.title, ...(row.ask && { ask: row.ask }), attachments: [] };
});

/**
 * A campaign with a page on the site, whose letter staff write: one in the
 * code, or one they made; undefined for pauseai.info's old ones, and any
 * other slug.
 */
export async function siteCampaign(slug: string): Promise<Campaign | undefined> {
  return campaignBySlug(slug) ?? (await madeCampaign(slug));
}

/**
 * Every campaign with a page on the site (siteCampaign), by slug and title:
 * the code's in their order, then those staff made, by title.
 */
export async function siteCampaigns(): Promise<{ slug: string; title: string }[]> {
  const made = await query<{ slug: string; title: string }>(
    "SELECT slug, title FROM campaigns WHERE created_by IS NOT NULL ORDER BY title COLLATE english, slug",
  );
  return [...CAMPAIGN_NAMES.map(({ slug, title }) => ({ slug, title })), ...made];
}

/** The address of a campaign's page on the site (siteCampaign); undefined for a slug with none. */
export async function siteCampaignPath(slug: string): Promise<string | undefined> {
  const campaign = await siteCampaign(slug);
  return campaign && campaignPath(campaign);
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
  const made = await madeCampaign(slug);
  if (!made) return undefined;
  const letters = await lettersFor(slug);
  return { slug, title: made.title, ask: made.ask ?? null, askFixed: letters > 0, deletable: letters === 0 };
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
      `INSERT INTO campaigns (slug, title, ask, created_by, created_at) VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (slug) DO NOTHING RETURNING slug`,
      [slug, fields.title, fields.ask, by],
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
      "SELECT ask FROM campaigns WHERE slug = $1 AND created_by IS NOT NULL FOR UPDATE",
      [slug],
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
      "SELECT title, ask FROM campaigns WHERE slug = $1 AND created_by IS NOT NULL FOR UPDATE",
      [slug],
      db,
    );
    if (!row) return { saved: false, reason: "gone" };
    if ((await lettersFor(slug, db)) > 0) return { saved: false, reason: "in-use" };
    await query("DELETE FROM campaigns WHERE slug = $1", [slug], db);
    await logChange(by, "delete campaign", { slug, ...row }, db);
    return { saved: true };
  });
}
