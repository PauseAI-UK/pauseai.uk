// AccountPermissions in the component gallery (app/(tools)/gallery/), in the staff admin
// group (app/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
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
