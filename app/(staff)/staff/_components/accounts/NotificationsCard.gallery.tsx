// NotificationsCard in the component gallery (app/(tools)/gallery/), in the staff admin
// group (app/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { TheirNotificationsExample, YourNotificationsExample } from "./NotificationsCard.gallery.client";

export const notificationsCardGallery: Example[] = [
  {
    name: "NotificationsCard",
    file: "app/(staff)/staff/_components/accounts/NotificationsCard.tsx",
    variants: [
      {
        label: "Yours: only your own or all of each part, who else gets all, and whether it's emailed",
        render: () => (
          <StaffPage as="div">
            <YourNotificationsExample />
          </StaffPage>
        ),
      },
      {
        label: "A staff member's, for an admin: every category, and whether it's emailed said, not chosen",
        render: () => (
          <StaffPage as="div">
            <TheirNotificationsExample />
          </StaffPage>
        ),
      },
    ],
  },
];
