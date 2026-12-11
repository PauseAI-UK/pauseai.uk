// NotificationsCard in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff admin
// group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { TheirNotificationsExample, YourNotificationsExample } from "./NotificationsCard.gallery.client";

export const notificationsCardGallery: Example[] = [
  {
    name: "NotificationsCard",
    file: "app/(staff)/staff/_components/accounts/NotificationsCard.tsx",
    variants: [
      {
        label: "Yours: under each section, a tick for All and for Email on each part, and who else gets all of it",
        render: () => (
          <StaffPage as="div">
            <YourNotificationsExample />
          </StaffPage>
        ),
      },
      {
        label: "A staff member's, for an admin: every part with notifications, its ticks off where they can't open it",
        render: () => (
          <StaffPage as="div">
            <TheirNotificationsExample />
          </StaffPage>
        ),
      },
    ],
  },
];
