// DeleteTwice in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "./StaffPage";
import { DeleteTwiceExample } from "./DeleteTwice.gallery.client";

export const deleteTwiceGallery: Example[] = [
  {
    name: "DeleteTwice",
    file: "app/(staff)/staff/_components/ui/DeleteTwice.tsx",
    variants: [
      {
        label:
          "Press once to arm it, twice to delete; one that can't be pressed; and one that's refused, saying why under itself",
        render: () => (
          <StaffPage as="div">
            <DeleteTwiceExample />
          </StaffPage>
        ),
      },
    ],
  },
];
