// DevLink in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { DevLink } from "./Dev";
import StaffPage from "./StaffPage";

export const devGallery: Example[] = [
  {
    name: "DevLink",
    file: "app/(staff)/staff/_components/ui/Dev.tsx",
    variants: [
      {
        label: "A fixture build's link in a list's row, in the development colour",
        render: () => (
          <StaffPage as="div">
            <DevLink href="#nights">Nights form</DevLink>
          </StaffPage>
        ),
      },
    ],
  },
];
