// CampaignName in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff interface: letters (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-letters.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import CampaignName from "./CampaignName";
import StaffPage from "./ui/StaffPage";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";

const [pm] = exampleCampaigns;

export const campaignNameGallery: Example[] = [
  {
    name: "CampaignName",
    file: "app/(staff)/staff/_components/CampaignName.tsx",
    variants: [
      {
        label: "Leading to its page, by its name or its slug; and plain, for staff who can't open it",
        render: () => (
          <StaffPage as="div">
            <p>
              <CampaignName slug={pm.slug} title={pm.title} /> · <CampaignName slug="old-campaign" /> ·{" "}
              <CampaignName slug={pm.slug} title={pm.title} linked={false} />
            </p>
          </StaffPage>
        ),
      },
    ],
  },
];
