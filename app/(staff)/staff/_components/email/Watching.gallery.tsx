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
        label: "Watching, as one of two watching; Watch, as someone who isn't; and Watch on what nobody watches",
        render: () => (
          <StaffPage as="div">
            <WatchingExample />
          </StaffPage>
        ),
      },
    ],
  },
];
