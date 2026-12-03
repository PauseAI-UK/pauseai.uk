// Watching in the component gallery (app/(tools)/gallery/), in the staff letters group (app/(tools)/gallery/_examples/staff-letters.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { WatchingExample } from "./Watching.gallery.client";

export const watchingGallery: Example[] = [
  {
    name: "Watching",
    file: "app/(staff)/staff/_components/email/Watching.tsx",
    variants: [
      {
        label:
          "Watching · 2, with Edit in its ⋯ menu; 2 watching, as someone who isn't; on what nobody watches; and the menu alone",
        render: () => (
          <StaffPage as="div">
            <WatchingExample />
          </StaffPage>
        ),
      },
    ],
  },
];
