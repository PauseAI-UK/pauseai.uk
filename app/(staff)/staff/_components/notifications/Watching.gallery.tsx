// Watching in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff letters group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-letters.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { WatchFormExample, WatchingExample } from "./Watching.gallery.client";

export const watchingGallery: Example[] = [
  {
    name: "Watching",
    file: "app/(staff)/staff/_components/notifications/Watching.tsx",
    variants: [
      {
        label:
          "Watching (2), then Edit; the same to someone who isn't watching; on what nobody watches; and Edit alone",
        render: () => (
          <StaffPage as="div">
            <WatchingExample />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "WatchForm",
    file: "app/(staff)/staff/_components/notifications/Watching.tsx",
    variants: [
      {
        label: "Stop watching, for one who is, then Watch, for one who isn't",
        render: () => (
          <StaffPage as="div">
            <WatchFormExample />
          </StaffPage>
        ),
      },
    ],
  },
];
