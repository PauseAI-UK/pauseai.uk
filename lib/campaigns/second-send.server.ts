import "server-only";
import { kindHas, type CampaignKind } from "@/lib/campaign-kinds";
import { logChange } from "@/lib/server/audit.server";
import { query, transaction } from "@/lib/server/db.server";
import type { SecondSendState } from "./second-send";

// A campaign's second send as staff set it and see it (./second-send.ts):
// when it goes and its opening line, on the campaign's row, and how many of
// its letters' writers wanted it, cancelled it or declined it, and how
// many have gone. The letters inbox sends it (lib/letters/second-send.server.ts).

/** A campaign's second send, if staff set one, with its letters counted by what became of their second send. */
export type SecondSend = {
  at: Date | null;
  opening: string | null;
  counts: Partial<Record<SecondSendState, number>>;
};

/** Campaign `slug`'s second send, for a campaign whose letter staff write; undefined for any other. */
export async function secondSendOf(slug: string): Promise<SecondSend | undefined> {
  const [campaign] = await query<{ kind: CampaignKind; at: Date | null; opening: string | null }>(
    `SELECT kind, second_send_at AS at, second_send_opening AS opening FROM campaigns WHERE slug = $1`,
    [slug],
  );
  if (!campaign || !kindHas(campaign.kind, "letterByStaff")) return undefined;
  const rows = await query<{ state: SecondSendState; n: number }>(
    `SELECT second_send AS state, count(*)::int AS n FROM letters_from_supporters
     WHERE campaign = $1 AND second_send IS NOT NULL GROUP BY second_send`,
    [slug],
  );
  return {
    at: campaign.at,
    opening: campaign.opening,
    counts: Object.fromEntries(rows.map(({ state, n }) => [state, n])),
  };
}

/**
 * Sets campaign `slug`'s second send, as `by`: when it goes and its opening
 * line, or, with `at` null, none, so nobody is offered it and the letters
 * that kept it don't go again. Refused for a campaign whose letter staff
 * don't write. Logs it.
 */
export async function setSecondSend(
  slug: string,
  at: Date | null,
  opening: string | null,
  by: string,
): Promise<{ saved: true } | { saved: false; reason: "gone" }> {
  return transaction(async (db) => {
    const [campaign] = await query<{ kind: CampaignKind }>(
      "SELECT kind FROM campaigns WHERE slug = $1 FOR UPDATE",
      [slug],
      db,
    );
    if (!campaign || !kindHas(campaign.kind, "letterByStaff")) return { saved: false, reason: "gone" };
    const set = at && opening ? { at, opening } : { at: null, opening: null };
    await query(
      "UPDATE campaigns SET second_send_at = $2, second_send_opening = $3 WHERE slug = $1",
      [slug, set.at, set.opening],
      db,
    );
    await logChange(by, "set second send", { slug, at: set.at?.toISOString() ?? null, opening: set.opening }, db);
    return { saved: true };
  });
}
