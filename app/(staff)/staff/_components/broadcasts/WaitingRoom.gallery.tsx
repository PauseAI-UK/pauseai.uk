// WaitingRoom in the component gallery (app/(tools)/gallery/), in the staff broadcasts group (app/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { CommunityLinkButtonExample, WaitingRoomExample } from "./WaitingRoom.gallery.client";
import {
  exampleAsked,
  exampleDismissed,
  exampleHeld,
  exampleLetIn,
  exampleLetInByStaff,
  exampleLink,
  exampleQuestion,
} from "./WaitingRoom.examples";

export const waitingRoomGallery: Example[] = [
  {
    name: "WaitingRoom",
    file: "app/(staff)/staff/_components/broadcasts/WaitingRoom.tsx",
    variants: [
      {
        label: "Someone held, their row open on why, and the buttons to let them in or dismiss them",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="held" people={[exampleHeld]} link={exampleLink} />
          </StaffPage>
        ),
      },
      {
        label: "Let in by the check, and by staff while the link waits for them to write",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="let-in" people={[exampleLetIn, exampleLetInByStaff]} link={exampleLink} />
          </StaffPage>
        ),
      },
      {
        label: "Someone who hasn't replied",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="asked" people={[exampleAsked]} link={exampleLink} />
          </StaffPage>
        ),
      },
      {
        label: "Dismissed",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="dismissed" people={[exampleDismissed]} link={exampleLink} />
          </StaffPage>
        ),
      },
      {
        label: "No link set, and nobody held",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="held" people={[]} />
          </StaffPage>
        ),
      },
    ],
  },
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
    name: "CommunityLinkButton",
    file: "app/(staff)/staff/_components/broadcasts/WaitingRoom.tsx",
    variants: [
      {
        label: "The page's button for the community's link, once one is set",
        render: () => (
          <StaffPage as="div">
            <CommunityLinkButtonExample link={exampleLink} />
          </StaffPage>
        ),
      },
      {
        label: "While none is set",
        render: () => (
          <StaffPage as="div">
            <CommunityLinkButtonExample />
          </StaffPage>
        ),
      },
    ],
  },
];
