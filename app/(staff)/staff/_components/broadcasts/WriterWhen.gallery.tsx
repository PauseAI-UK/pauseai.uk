// WriterWhen in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { WriterWhenExample } from "./WriterWhen.gallery.client";

export const writerWhenGallery: Example[] = [
  {
    name: "WriterWhen",
    file: "app/(staff)/staff/_components/broadcasts/WriterWhen.tsx",
    variants: [
      {
        label: "Once, at a time",
        render: () => (
          <StaffPage as="div">
            <WriterWhenExample />
          </StaffPage>
        ),
      },
    ],
  },
];
