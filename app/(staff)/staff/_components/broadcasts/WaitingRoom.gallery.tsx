// WaitingRoom in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff broadcasts group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { CommunityLinkButtonExample, WaitingRoomExample } from "./WaitingRoom.gallery.client";
import {
  exampleAsked,
  exampleAskedWhy,
  exampleDismissed,
  exampleHeld,
  exampleLetIn,
  exampleLetInByStaff,
  exampleLink,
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
        label: "Gone quiet: someone who hasn't replied, and someone held whom staff have asked why",
        render: () => (
          <StaffPage as="div">
            <WaitingRoomExample state="asked" people={[exampleAskedWhy, exampleAsked]} link={exampleLink} />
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
