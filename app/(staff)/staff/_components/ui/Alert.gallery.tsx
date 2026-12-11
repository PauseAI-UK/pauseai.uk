// Alert in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import Alert from "./Alert";
import StaffPage from "./StaffPage";

export const alertGallery: Example[] = [
  {
    name: "Alert",
    file: "app/(staff)/staff/_components/ui/Alert.tsx",
    variants: [
      {
        label: "An error, something waiting, and something just done",
        render: () => (
          <StaffPage as="div">
            <Alert>An example of something that went wrong.</Alert>
            <Alert tone="amber">An example of something waiting for a person.</Alert>
            <Alert tone="green">An example of something just done.</Alert>
          </StaffPage>
        ),
      },
    ],
  },
];
