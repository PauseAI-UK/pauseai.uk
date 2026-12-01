// NotificationStrips in the component gallery (app/(tools)/gallery/), in the staff letters group (app/(tools)/gallery/_examples/staff-letters.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { NotificationStripsExample } from "./NotificationStrips.gallery.client";

export const notificationStripsGallery: Example[] = [
  {
    name: "NotificationStrips",
    file: "app/(staff)/staff/_components/email/NotificationStrips.tsx",
    variants: [
      {
        label: "A to do of yours, something broken of someone else's, and news, with Dismiss",
        render: () => (
          <StaffPage as="div">
            <NotificationStripsExample />
          </StaffPage>
        ),
      },
    ],
  },
];
