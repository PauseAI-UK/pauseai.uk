// StaffForbidden in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface's shell.
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import StaffForbidden from "./StaffForbidden";

export const staffForbiddenGallery: Example[] = [
  {
    name: "StaffForbidden",
    file: "app/(staff)/staff/_components/shell/StaffForbidden.tsx",
    variants: [
      {
        label: "In place of a staff page someone can't open: here, an address in no part",
        render: () => (
          <StaffPage as="div">
            <StaffForbidden admins={["jane.smith@pauseai.uk", "admin@pauseai.uk"]} />
          </StaffPage>
        ),
      },
    ],
  },
];
