// Waiting in the component gallery (app/(tools)/gallery/), in the staff interface: its kit (app/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "./StaffPage";
import Waiting from "./Waiting";

export const waitingGallery: Example[] = [
  {
    name: "Waiting",
    file: "app/(staff)/staff/_components/ui/Waiting.tsx",
    variants: [
      {
        label: "Yours, then someone else's",
        render: () => (
          <StaffPage as="div">
            <p>
              <Waiting whose="yours" /> Polly Placeholder MP
            </p>
            <p>
              <Waiting whose="others" /> Testy McTestface MP
            </p>
          </StaffPage>
        ),
      },
    ],
  },
];
