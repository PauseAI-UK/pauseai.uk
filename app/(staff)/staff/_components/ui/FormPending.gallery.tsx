// FormPending in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import FormPending from "./FormPending";
import StaffPage from "./StaffPage";

export const formPendingGallery: Example[] = [
  {
    name: "FormPending",
    file: "app/(staff)/staff/_components/ui/FormPending.tsx",
    variants: [
      {
        label: "Unseen, in a list's search form: marks it pending while its search loads, for the line along the top",
        render: () => (
          <StaffPage as="div">
            <form>
              <FormPending />
            </form>
          </StaffPage>
        ),
      },
    ],
  },
];
