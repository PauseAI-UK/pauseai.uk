// RollingTimes in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff broadcasts group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { ChangeRollingFormExample, HowItGoesExample, RollingRowsExample } from "./RollingTimes.gallery.client";

export const rollingTimesGallery: Example[] = [
  {
    name: "HowItGoes",
    file: "app/(staff)/staff/_components/broadcasts/RollingTimes.tsx",
    variants: [{ label: "Rolling chosen", render: () => <HowItGoesExample /> }],
  },
  {
    name: "RollingRows",
    file: "app/(staff)/staff/_components/broadcasts/RollingTimes.tsx",
    variants: [
      {
        label: "A day after they sign up for an event, no last day",
        render: () => (
          <StaffPage as="div">
            <RollingRowsExample />
          </StaffPage>
        ),
      },
      {
        label: "With its last day",
        render: () => (
          <StaffPage as="div">
            <RollingRowsExample ended />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ChangeRollingForm",
    file: "app/(staff)/staff/_components/broadcasts/RollingTimes.tsx",
    variants: [
      {
        label: "Its days and its last day",
        render: () => (
          <StaffPage as="div">
            <ChangeRollingFormExample />
          </StaffPage>
        ),
      },
    ],
  },
];
