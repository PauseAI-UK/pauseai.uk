// PasteKey in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff admin group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { PasteKeyExample } from "./KeyCard.gallery.client";

export const pasteKeyGallery: Example[] = [
  {
    name: "PasteKey",
    file: "app/(staff)/staff/_components/keys/PasteKey.tsx",
    variants: [
      {
        label: "For a key there's none of yet: its bubble holds the box to paste it into",
        render: () => (
          <StaffPage as="div">
            <PasteKeyExample replacing={false} />
          </StaffPage>
        ),
      },
      {
        label: "For a key to replace",
        render: () => (
          <StaffPage as="div">
            <PasteKeyExample replacing />
          </StaffPage>
        ),
      },
    ],
  },
];
