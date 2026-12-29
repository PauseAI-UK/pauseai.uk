// WaitingAnswer in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx), shown on the waiting room's page, where it is.
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { WaitingRoomExample } from "./WaitingRoom.gallery.client";
import { exampleHeld, exampleLetInByStaff, exampleLink, exampleQuestion } from "./WaitingRoom.examples";

export const waitingAnswerGallery: Example[] = [
  {
    name: "WaitingAnswer",
    file: "app/(staff)/staff/_components/broadcasts/WaitingAnswer.tsx",
    variants: [
      {
        label:
          "To check: someone let in who wrote again, with Reply and Nothing to do; someone held, Reply beside Approve and Reject",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample
              state="held"
              people={[exampleQuestion, { ...exampleHeld, answerable: true }]}
              link={exampleLink}
            />
          </StaffPage>
        ),
      },
      {
        label: "Someone held who last wrote over a day ago, whom WhatsApp won't let us reply to",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="held" people={[exampleHeld]} link={exampleLink} />
          </StaffPage>
        ),
      },
    ],
  },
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
