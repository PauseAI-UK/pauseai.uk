// StaffForbidden in the component gallery (app/(tools)/gallery/), in the staff interface's shell.
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import StaffForbidden from "./StaffForbidden";

export const staffForbiddenGallery: Example[] = [
  {
    name: "StaffForbidden",
    file: "app/(staff)/staff/_components/shell/StaffForbidden.tsx",
    variants: [
      {
        label: "In place of a staff page in a part someone can't open",
        render: () => (
          <StaffPage as="div">
            <StaffForbidden part="supporters/people" admins={["jane.smith@pauseai.uk", "admin@pauseai.uk"]} />
          </StaffPage>
        ),
      },
    ],
  },
];
