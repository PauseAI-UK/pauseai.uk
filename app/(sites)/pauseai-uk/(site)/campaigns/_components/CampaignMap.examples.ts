import type { CampaignMap } from "@/lib/campaigns/campaign-map.server";
import { HEXED_CONSTITUENCIES } from "@/lib/campaigns/hex-map";

// The map's data for the gallery and the tests: every constituency, with
// letters spread over them as the bins go, a few with people coming to the
// lobby, and one with no MP.

/** A made-up count for the constituency at `i`: most none, some a few, a handful many. */
const lettersAt = (i: number) => [0, 0, 0, 1, 0, 3, 0, 7, 0, 0, 12, 2][i % 12];

export const exampleMap: CampaignMap = {
  seats: HEXED_CONSTITUENCIES.map((constituency, i) => ({
    constituency,
    mp: constituency === "Ipswich" ? null : "Polly Placeholder",
    party: i % 3 === 0 ? null : "Labour",
    letters: lettersAt(i),
    lobbying: constituency === "Leeds Central and Headingley" ? 4 : 0,
  })),
  letters: HEXED_CONSTITUENCIES.reduce((sum, _, i) => sum + lettersAt(i), 0),
  lobbying: 37,
};
