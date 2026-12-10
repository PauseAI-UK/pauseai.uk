// ReadAgain in the component gallery (app/(tools)/gallery/), in the staff admin and accounts group (app/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { ReadAgainExample } from "./ReadAgain.gallery.client";

export const readAgainGallery: Example[] = [
  {
    name: "ReadAgain",
    file: "app/(staff)/staff/_components/jobs/ReadAgain.tsx",
    variants: [
      {
        label: "After an email the letters inbox didn't understand",
        render: () => (
          <StaffPage as="div">
            <ReadAgainExample />
          </StaffPage>
        ),
      },
    ],
  },
];
