import "server-only";
import { FOUND_BY_POSTCODE } from "@/lib/politicians/records.server";
import { query } from "@/lib/server/db.server";
import { HEXED_CONSTITUENCIES } from "./hex-map";

// The map on a campaign's page (CampaignMap): each constituency with its MP,
// how many letters supporters have sent its MP through any of our
// campaigns, whoever was MP when they wrote, and how many from there are
// coming to lobby Parliament; and the totals over it. Worked out each time
// the page is built, from the letters and the lobby's guests, and never
// stored.

/** A constituency on the map. */
export type MapSeat = {
  /** Its official name (lib/politicians/constituencies.ts). */
  constituency: string;
  /** Its MP now, and their party, if it has one we know. */
  mp: string | null;
  party: string | null;
  letters: number;
  lobbying: number;
};

/** The map: every constituency, the letters in all, and everyone coming to the lobby, wherever they live. */
export type CampaignMap = { seats: MapSeat[]; letters: number; lobbying: number };

/** How many are coming to the lobby: by constituency, and in all, counting those whose constituency isn't known. */
export type Lobbying = { byConstituency: Map<string, number>; total: number };

/**
 * The map of every constituency it draws: the letters supporters wrote in
 * every campaign, kept to go or gone, to MPs other than the test ones, by
 * the constituency of the MP each was to; and `lobbying`, the lobby's guests.
 */
export async function campaignMap(lobbying: Lobbying): Promise<CampaignMap> {
  const [sent, mps] = await Promise.all([
    query<{ constituency: string; letters: number }>(
      `SELECT p.constituency, count(*)::int AS letters
       FROM letters_from_supporters s JOIN letters l USING (id) JOIN politicians p ON p.id = l.notable_person_id
       WHERE l.status <> 'not_sent' AND NOT p.is_test AND ${FOUND_BY_POSTCODE} AND p.constituency IS NOT NULL
       GROUP BY p.constituency`,
    ),
    query<{ constituency: string; mp: string; party: string | null }>(
      `SELECT p.constituency, n.name AS mp, nullif(p.party, '') AS party
       FROM politicians p JOIN notable_people n ON n.id = p.id
       WHERE ${FOUND_BY_POSTCODE} AND NOT p.is_test AND n.status = 'in_office' AND p.constituency IS NOT NULL`,
    ),
  ]);
  const letters = new Map(sent.map((row) => [row.constituency, row.letters]));
  const mpOf = new Map(mps.map((row) => [row.constituency, row]));
  const seats = HEXED_CONSTITUENCIES.map((constituency) => ({
    constituency,
    mp: mpOf.get(constituency)?.mp ?? null,
    party: mpOf.get(constituency)?.party ?? null,
    letters: letters.get(constituency) ?? 0,
    lobbying: lobbying.byConstituency.get(constituency) ?? 0,
  }));
  return { seats, letters: seats.reduce((sum, seat) => sum + seat.letters, 0), lobbying: lobbying.total };
}
