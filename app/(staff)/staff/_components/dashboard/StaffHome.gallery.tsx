// StaffHome in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff admin and accounts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-admin.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffHome from "./StaffHome";
import { EVERY_PART, exampleDashboard } from "./StaffDashboard.examples";
import StaffPage from "../ui/StaffPage";

export const staffHomeGallery: Example[] = [
  {
    name: "StaffHome",
    file: "app/(staff)/staff/_components/dashboard/StaffHome.tsx",
    variants: [
      {
        label: "The dashboard",
        render: () => (
          <StaffPage as="div">
            <StaffHome organisation={DEFAULT_ORGANISATION} dashboard={exampleDashboard} permissions={EVERY_PART} />
          </StaffPage>
        ),
      },
    ],
  },
];
