// AccountPermissions in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff admin
// group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { AccountPermissionsExample } from "./AccountPermissions.gallery.client";

export const accountPermissionsGallery: Example[] = [
  {
    name: "AccountPermissions",
    file: "app/(staff)/staff/_components/accounts/AccountPermissions.tsx",
    variants: [
      {
        label: "A tick for each section and part, like the sidebar; Save logged",
        render: () => (
          <StaffPage as="div">
            <AccountPermissionsExample />
          </StaffPage>
        ),
      },
    ],
  },
];
