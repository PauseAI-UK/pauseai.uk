// CampaignView in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff letters group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-letters.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import CampaignView from "./CampaignView";
import { exampleChanged, exampleCampaign, exampleCampaignNoAsk, exampleVersions } from "./CampaignPages.examples";
import { emptyLettersSearch, exampleLetter } from "../letters/LettersTable.examples";
import StaffPage from "../ui/StaffPage";

export const campaignViewGallery: Example[] = [
  {
    name: "CampaignView",
    file: "app/(staff)/staff/_components/campaigns/CampaignView.tsx",
    variants: [
      {
        label: "With an ask",
        render: () => (
          <StaffPage as="div">
            <CampaignView
              organisation={DEFAULT_ORGANISATION}
              campaign={exampleCampaign}
              versions={exampleVersions}
              changed={exampleChanged}
              letters={{
                letters: [exampleLetter, { ...exampleLetter, id: 2, status: "sent", answer: "signed" }],
                total: 150,
                pages: 2,
                pageSize: 100,
              }}
              search={emptyLettersSearch}
            />
          </StaffPage>
        ),
      },
      {
        label: "With no ask",
        render: () => (
          <StaffPage as="div">
            <CampaignView
              organisation={DEFAULT_ORGANISATION}
              campaign={exampleCampaignNoAsk}
              versions={[]}
              changed={exampleChanged}
              letters={{ letters: [], total: 0, pages: 1, pageSize: 100 }}
              search={emptyLettersSearch}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
