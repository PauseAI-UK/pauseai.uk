// StaffDashboard in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff admin and accounts group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-admin.tsx).
import { OrganisationPages } from "@/components/layout/StaffShell";
import { DEFAULT_ORGANISATION, TREATY_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffDashboard from "./StaffDashboard";
import { exampleDashboard, exampleQuietDashboard } from "./StaffDashboard.examples";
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
        label: "AI Treaty Now's: the one group it has a part of, in its accent",
        render: () => (
          <OrganisationPages organisation={TREATY_ORGANISATION}>
            <StaffPage as="div">
              <StaffDashboard organisation={TREATY_ORGANISATION} dashboard={exampleDashboard} />
            </StaffPage>
          </OrganisationPages>
        ),
      },
    ],
  },
];
