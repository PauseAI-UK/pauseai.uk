// BroadcastSupporters in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff broadcasts group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import {
  BroadcastSupportersExample,
  ChoosingBroadcastFrameExample,
  EmailGoingExample,
} from "./BroadcastSupporters.gallery.client";

export const broadcastSupportersGallery: Example[] = [
  {
    name: "BroadcastSupporters",
    file: "app/(staff)/staff/_components/broadcasts/BroadcastSupporters.tsx",
    variants: [
      {
        label: "With a Consent filter answered yes; without one there's none",
        render: () => (
          <StaffPage as="div">
            <BroadcastSupportersExample />
          </StaffPage>
        ),
      },
      {
        label: "On an event's page, an event message to those going, whatever the Consent",
        render: () => (
          <StaffPage as="div">
            <EmailGoingExample />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ChoosingBroadcastFrame",
    file: "app/(staff)/staff/_components/broadcasts/BroadcastSupporters.tsx",
    variants: [
      {
        label: "Change who: the dark strip at the top, and the bar at the foot",
        render: () => (
          <StaffPage as="div">
            <ChoosingBroadcastFrameExample />
          </StaffPage>
        ),
      },
    ],
  },
];
