// WriterWho in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { WriterWhoExample } from "./WriterWho.gallery.client";

export const writerWhoGallery: Example[] = [
  {
    name: "WriterWho",
    file: "app/(staff)/staff/_components/broadcasts/WriterWho.tsx",
    variants: [
      {
        label: "Who else it's to",
        render: () => (
          <StaffPage as="div">
            <WriterWhoExample />
          </StaffPage>
        ),
      },
    ],
  },
];
