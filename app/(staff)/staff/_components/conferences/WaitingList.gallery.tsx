// WaitingList in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { Card } from "../ui/Grid";
import { exampleWaiting } from "./Conference.examples";
import WaitingList from "./WaitingList";

/** Approve and Decline, which do nothing here. */
const decide = async () => ({ ok: true as const });

export const waitingListGallery: Example[] = [
  {
    name: "WaitingList",
    file: "app/(staff)/staff/_components/conferences/WaitingList.tsx",
    variants: [
      {
        label:
          "Someone who asked by the form for the panel and a bed, someone who registered for it on Luma alone, and someone waiting for a bed alone",
        render: () => (
          <StaffPage as="div">
            <Card title="Waiting for a decision">
              <WaitingList slug="pausecon-2027" people={exampleWaiting} decide={decide} />
            </Card>
          </StaffPage>
        ),
      },
      {
        label: "Nobody waiting",
        render: () => (
          <StaffPage as="div">
            <Card title="Waiting for a decision">
              <WaitingList slug="pausecon-2027" people={[]} decide={decide} />
            </Card>
          </StaffPage>
        ),
      },
    ],
  },
];
