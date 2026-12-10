// StaffMember in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffMember, { StaffSentence } from "./StaffMember";
import StaffPage from "./StaffPage";

export const staffMemberGallery: Example[] = [
  {
    name: "StaffMember",
    file: "app/(staff)/staff/_components/ui/StaffMember.tsx",
    variants: [
      {
        label: "In a sentence, and in a narrow column, where it breaks before the @",
        render: () => (
          <StaffPage as="div">
            <p>
              Imported by <StaffMember email="jo@pauseai.uk" /> on 3 Nov 2026
            </p>
            <p style={{ width: "8rem" }}>
              <StaffMember email="samuel.whitlock@pauseai.uk" />
            </p>
          </StaffPage>
        ),
      },
      {
        label: "Whole, on one line that cuts it short, as the sidebar has your address",
        render: () => (
          <StaffPage as="div">
            <p style={{ width: "8rem", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
              <StaffMember email="samuel.whitlock@pauseai.uk" whole />
            </p>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "StaffSentence",
    file: "app/(staff)/staff/_components/ui/StaffMember.tsx",
    variants: [
      {
        label: "A line of copy that names a staff member, with StaffMember where it does",
        render: () => (
          <StaffPage as="div">
            <p>
              <StaffSentence words={(who) => `Sent by ${who} at 10:24`} email="samuel.whitlock@pauseai.uk" />
            </p>
          </StaffPage>
        ),
      },
    ],
  },
];
