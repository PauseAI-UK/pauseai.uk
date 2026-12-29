// WriterFrom in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { EmailFromExample, TextFromExample } from "./WriterFrom.gallery.client";

export const writerFromGallery: Example[] = [
  {
    name: "EmailFrom",
    file: "app/(staff)/staff/_components/broadcasts/WriterFrom.tsx",
    variants: [
      {
        label: "With a daily limit",
        render: () => (
          <StaffPage as="div">
            <EmailFromExample />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "TextFrom",
    file: "app/(staff)/staff/_components/broadcasts/WriterFrom.tsx",
    variants: [
      {
        label: "Our WhatsApp number",
        render: () => (
          <StaffPage as="div">
            <TextFromExample />
          </StaffPage>
        ),
      },
      {
        label: "Before there is one",
        render: () => (
          <StaffPage as="div">
            <TextFromExample none />
          </StaffPage>
        ),
      },
    ],
  },
];
