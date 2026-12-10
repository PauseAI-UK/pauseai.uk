// CampaignLetterWriter in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings and
// events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { CampaignLetterWriterExample } from "./CampaignLetterWriter.gallery.client";

export const campaignLetterWriterGallery: Example[] = [
  {
    name: "CampaignLetterWriter",
    file: "app/(staff)/staff/_components/campaigns/CampaignLetterWriter.tsx",
    variants: [
      {
        label: "The bill's draft letter, with its part for MPs who signed ControlAI's letter",
        render: () => (
          <StaffPage as="div">
            <CampaignLetterWriterExample />
          </StaffPage>
        ),
      },
    ],
  },
];
