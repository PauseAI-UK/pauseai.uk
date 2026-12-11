// Decide in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings
// and events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { DecideExample } from "./Decide.gallery.client";

export const decideGallery: Example[] = [
  {
    name: "Decide",
    file: "app/(staff)/staff/_components/conferences/Decide.tsx",
    variants: [
      {
        label: "Approve and Decline for a bed, inside the review's Decisions, which says what was decided above them",
        render: () => (
          <StaffPage as="div">
            <DecideExample />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "Decisions",
    file: "app/(staff)/staff/_components/conferences/Decide.tsx",
    variants: [
      {
        label: "Around the review: once Decide's buttons are pressed, a green line above them says what was decided",
        render: () => (
          <StaffPage as="div">
            <DecideExample />
          </StaffPage>
        ),
      },
    ],
  },
];
