import type { EditableCampaign } from "@/lib/campaigns/made-campaigns.server";

// Fake campaigns staff made, for CampaignForm's tests and the gallery.

/** One with no letters yet: its ask can change, and it can be deleted. */
export const exampleNewCampaign: EditableCampaign = {
  slug: "stop-the-race",
  title: "Stop the race",
  ask: null,
  askFixed: false,
  deletable: true,
};

/** One supporters have written letters for: its ask is fixed, and it stays. */
export const exampleWrittenCampaign: EditableCampaign = {
  slug: "ban-superintelligence",
  title: "Ban superintelligence",
  ask: "controlai-letter",
  askFixed: true,
  deletable: false,
};
