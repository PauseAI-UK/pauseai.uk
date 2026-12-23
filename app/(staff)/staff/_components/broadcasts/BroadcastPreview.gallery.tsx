// BroadcastPreview in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { BroadcastPreviewExample } from "./BroadcastPreview.gallery.client";

export const broadcastPreviewGallery: Example[] = [
  {
    name: "BroadcastPreview",
    file: "app/(staff)/staff/_components/broadcasts/BroadcastPreview.tsx",
    variants: [
      {
        label: "An email",
        render: () => (
          <StaffPage as="div">
            <BroadcastPreviewExample />
          </StaffPage>
        ),
      },
    ],
  },
];
