// Badge in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import Badge from "./Badge";
import StaffPage from "./StaffPage";

export const badgeGallery: Example[] = [
  {
    name: "Badge",
    file: "app/(staff)/staff/_components/ui/Badge.tsx",
    variants: [
      {
        label: "Yours, orange; someone else's, grey",
        render: () => (
          <StaffPage as="div">
            <p>
              Broadcasts <Badge>3</Badge> <Badge tone="grey">+2</Badge>
            </p>
            <p>
              Press <Badge tone="grey">4</Badge>
            </p>
          </StaffPage>
        ),
      },
    ],
  },
];
