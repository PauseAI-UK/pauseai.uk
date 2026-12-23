// TemplateWriter in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { TemplateWriterExample } from "./TemplateWriter.gallery.client";

export const templateWriterGallery: Example[] = [
  {
    name: "TemplateWriter",
    file: "app/(staff)/staff/_components/broadcasts/TemplateWriter.tsx",
    variants: [
      {
        label: "New words, with others for some recipients",
        render: () => (
          <StaffPage as="div">
            <TemplateWriterExample />
          </StaffPage>
        ),
      },
    ],
  },
];
