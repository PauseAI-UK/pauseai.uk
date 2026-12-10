// CampaignReplyThread in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff letters group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-letters.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { CampaignReplyThreadExample } from "./CampaignReplyThread.gallery.client";

export const campaignReplyThreadGallery: Example[] = [
  {
    name: "CampaignReplyThread",
    file: "app/(staff)/staff/_components/campaigns/CampaignReplyThread.tsx",
    variants: [
      {
        label: "The MP's reply waiting: Set answer for the campaign's ask, and Nothing to do",
        render: () => (
          <StaffPage as="div">
            <CampaignReplyThreadExample />
          </StaffPage>
        ),
      },
      {
        label: "For a campaign with no ask: Nothing to do alone",
        render: () => (
          <StaffPage as="div">
            <CampaignReplyThreadExample noAsk />
          </StaffPage>
        ),
      },
      {
        label: "None waiting: the reply marked as needing nothing, saying by whom",
        render: () => (
          <StaffPage as="div">
            <CampaignReplyThreadExample dealt />
          </StaffPage>
        ),
      },
    ],
  },
];
