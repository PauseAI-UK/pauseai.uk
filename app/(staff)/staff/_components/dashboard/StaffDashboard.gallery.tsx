// StaffDashboard in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff admin and accounts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-admin.tsx).
import { OrganisationPages } from "@/components/layout/StaffShell";
import { DEFAULT_ORGANISATION, permissionsAt, TREATY_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffDashboard from "./StaffDashboard";
import { EVERY_PART, exampleDashboard, exampleManyCampaigns, exampleQuietDashboard } from "./StaffDashboard.examples";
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
            <StaffDashboard organisation={DEFAULT_ORGANISATION} dashboard={exampleDashboard} permissions={EVERY_PART} />
          </StaffPage>
        ),
      },
      {
        label: "A quiet month: nothing waiting, nothing counted",
        render: () => (
          <StaffPage as="div">
            <StaffDashboard
              organisation={DEFAULT_ORGANISATION}
              dashboard={exampleQuietDashboard}
              permissions={EVERY_PART}
            />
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
              permissions={EVERY_PART}
            />
          </StaffPage>
        ),
      },
      {
        label: "Someone who may open only the supporters list: its tiles alone",
        render: () => (
          <StaffPage as="div">
            <StaffDashboard
              organisation={DEFAULT_ORGANISATION}
              dashboard={exampleDashboard}
              permissions={["supporters/people"]}
            />
          </StaffPage>
        ),
      },
      {
        label: "AI Treaty Now's admin: the tiles of the parts it has, in its accent",
        render: () => (
          <OrganisationPages organisation={TREATY_ORGANISATION}>
            <StaffPage as="div">
              <StaffDashboard
                organisation={TREATY_ORGANISATION}
                dashboard={exampleDashboard}
                permissions={permissionsAt(TREATY_ORGANISATION, EVERY_PART)}
              />
            </StaffPage>
          </OrganisationPages>
        ),
      },
    ],
  },
];
