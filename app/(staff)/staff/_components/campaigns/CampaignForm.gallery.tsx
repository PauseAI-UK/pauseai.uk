// CampaignForm in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings and
// events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { CampaignFormExample } from "./CampaignForm.gallery.client";
import { exampleNewCampaign, exampleWrittenCampaign } from "./CampaignForm.examples";

export const campaignFormGallery: Example[] = [
  {
    name: "CampaignForm",
    file: "app/(staff)/staff/_components/campaigns/CampaignForm.tsx",
    variants: [
      {
        label: "A new campaign",
        render: () => (
          <StaffPage as="div">
            <CampaignFormExample campaign={null} />
          </StaffPage>
        ),
      },
      {
        label: "One with no letters yet, which can be deleted",
        render: () => (
          <StaffPage as="div">
            <CampaignFormExample campaign={exampleNewCampaign} />
          </StaffPage>
        ),
      },
      {
        label: "One with letters: its ask fixed, and kept",
        render: () => (
          <StaffPage as="div">
            <CampaignFormExample campaign={exampleWrittenCampaign} />
          </StaffPage>
        ),
      },
    ],
  },
];
