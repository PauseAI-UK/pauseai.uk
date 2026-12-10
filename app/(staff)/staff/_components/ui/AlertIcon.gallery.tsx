// AlertIcon in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import AlertIcon from "./AlertIcon";
import StaffPage from "./StaffPage";

export const alertIconGallery: Example[] = [
  {
    name: "AlertIcon",
    file: "app/(staff)/staff/_components/ui/AlertIcon.tsx",
    variants: [
      {
        label: "To see to, broken, going, and waiting on someone else",
        render: () => (
          <StaffPage as="div">
            <AlertIcon tone="amber" /> <AlertIcon tone="red" /> <AlertIcon tone="blue" />{" "}
            <AlertIcon tone="blue" waiting />
          </StaffPage>
        ),
      },
    ],
  },
];
