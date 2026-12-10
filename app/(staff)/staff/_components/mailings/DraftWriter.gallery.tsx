// DraftWriter in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff broadcasts group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import StaffPage from "../ui/StaffPage";
import { TestSent } from "./DraftWriter";
import { DraftFootExample, DraftTitleExample } from "./DraftWriter.gallery.client";

export const draftWriterGallery: Example[] = [
  {
    name: "DraftTitle",
    file: "app/(staff)/staff/_components/mailings/DraftWriter.tsx",
    variants: [
      {
        label: "With whether it's saved",
        render: () => (
          <StaffPage as="div">
            <DraftTitleExample />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ScheduleButton",
    file: "app/(staff)/staff/_components/mailings/DraftWriter.tsx",
    variants: [
      {
        label: "A draft's foot: when it goes, Schedule enabled and refused, and what stops it",
        render: () => (
          <StaffPage as="div">
            <DraftFootExample />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "TestSent",
    file: "app/(staff)/staff/_components/mailings/DraftWriter.tsx",
    variants: [
      {
        label: "Sent, and not",
        render: () => (
          <StaffPage as="div">
            <TestSent line={broadcastsCopy.broadcastPages.testSent("+447700900123")} sent />
            <TestSent line={broadcastsCopy.broadcastPages.testFailed} sent={false} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ProblemList",
    file: "app/(staff)/staff/_components/mailings/DraftWriter.tsx",
    variants: [
      {
        label: "With what stops it, and with nothing",
        render: () => (
          <StaffPage as="div">
            <DraftFootExample />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "DueSection",
    file: "app/(staff)/staff/_components/mailings/DraftWriter.tsx",
    variants: [
      {
        label: "No time chosen yet",
        render: () => (
          <StaffPage as="div">
            <DraftFootExample />
          </StaffPage>
        ),
      },
    ],
  },
];
