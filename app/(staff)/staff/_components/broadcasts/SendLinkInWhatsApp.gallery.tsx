// SendLinkInWhatsApp in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx), shown on the waiting room's page, where it is.
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { WaitingRoomExample } from "./WaitingRoom.gallery.client";
import { exampleHeld, exampleLetInByStaff, exampleLink } from "./WaitingRoom.examples";

export const sendLinkInWhatsAppGallery: Example[] = [
  {
    name: "SendLinkInWhatsApp",
    file: "app/(staff)/staff/_components/broadcasts/SendLinkInWhatsApp.tsx",
    variants: [
      {
        label: "In Approve's place, for someone held who last wrote over a day ago",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="held" people={[exampleHeld]} link={exampleLink} />
          </StaffPage>
        ),
      },
      {
        label: "For someone approved, once their row is opened, whom the site couldn't send the link",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="let-in" people={[exampleLetInByStaff]} link={exampleLink} />
          </StaffPage>
        ),
      },
    ],
  },
];
