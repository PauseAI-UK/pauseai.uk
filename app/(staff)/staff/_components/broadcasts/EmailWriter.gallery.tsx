// EmailWriter in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { EmailWriterExample } from "./EmailWriter.gallery.client";

export const emailWriterGallery: Example[] = [
  {
    name: "EmailWriter",
    file: "app/(staff)/staff/_components/broadcasts/EmailWriter.tsx",
    variants: [
      {
        label: "An email being written",
        render: () => (
          <StaffPage as="div">
            <EmailWriterExample />
          </StaffPage>
        ),
      },
    ],
  },
];
