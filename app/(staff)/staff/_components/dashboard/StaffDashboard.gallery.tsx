// StaffDashboard in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff admin and accounts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-admin.tsx).
import { OrganisationPages } from "@/components/layout/StaffShell";
import { DEFAULT_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffDashboard from "./StaffDashboard";
import { exampleDashboard, exampleManyCampaigns, exampleQuietDashboard } from "./StaffDashboard.examples";
import StaffPage from "../ui/StaffPage";

export const staffDashboardGallery: Example[] = [
  {
    name: "StaffDashboard",
    file: "app/(staff)/staff/_components/dashboard/StaffDashboard.tsx",
    variants: [
      {
        label: "A busy week with something waiting of each kind",
        render: () => (
          <StaffPage as="div">
            <StaffDashboard organisation={DEFAULT_ORGANISATION} dashboard={exampleDashboard} />
          </StaffPage>
        ),
      },
      {
        label: "A quiet month: nothing waiting, nothing counted",
        render: () => (
          <StaffPage as="div">
            <StaffDashboard organisation={DEFAULT_ORGANISATION} dashboard={exampleQuietDashboard} />
          </StaffPage>
        ),
      },
      {
        label: "Letters in more campaigns than the bar has colours for, the last few as one part",
        render: () => (
          <StaffPage as="div">
            <StaffDashboard
              organisation={DEFAULT_ORGANISATION}
              dashboard={{
                ...exampleDashboard,
                counts: { ...exampleDashboard.counts, lettersSent: { current: 19, previous: 8 } },
                byCampaign: { ...exampleDashboard.byCampaign, lettersSent: exampleManyCampaigns },
              }}
            />
          </StaffPage>
        ),
      },
      {
        label: "Safe AI Alliance US's: the tiles of the parts it has, in its accent",
        render: () => (
          <OrganisationPages organisation={ALLIANCE_ORGANISATION}>
            <StaffPage as="div">
              <StaffDashboard organisation={ALLIANCE_ORGANISATION} dashboard={exampleDashboard} />
            </StaffPage>
          </OrganisationPages>
        ),
      },
    ],
  },
];
