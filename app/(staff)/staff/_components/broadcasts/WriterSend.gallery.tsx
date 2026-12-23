// WriterSend in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { WriterSendExample } from "./WriterSend.gallery.client";

export const writerSendGallery: Example[] = [
  {
    name: "WriterSend",
    file: "app/(staff)/staff/_components/broadcasts/WriterSend.tsx",
    variants: [
      {
        label: "An email, ready to schedule",
        render: () => (
          <StaffPage as="div">
            <WriterSendExample />
          </StaffPage>
        ),
      },
      {
        label: "A text, with what stops it",
        render: () => (
          <StaffPage as="div">
            <WriterSendExample text />
          </StaffPage>
        ),
      },
    ],
  },
];
