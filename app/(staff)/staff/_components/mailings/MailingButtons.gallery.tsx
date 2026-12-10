// MailingButtons in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings and events
// group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { CopyMailingExample, MailingButtonsExample, ResumeBroadcastExample } from "./MailingButtons.gallery.client";

export const mailingButtonsGallery: Example[] = [
  {
    name: "CopyMailing",
    file: "app/(staff)/staff/_components/mailings/MailingButtons.tsx",
    variants: [
      {
        label: "At the top right of a mailing's or a broadcast's page",
        render: () => (
          <StaffPage as="div">
            <CopyMailingExample id={8} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "DeleteDraft",
    file: "app/(staff)/staff/_components/mailings/MailingButtons.tsx",
    variants: [
      {
        label: "Delete draft, which asks to be sure, and Stop",
        render: () => (
          <StaffPage as="div">
            <MailingButtonsExample id={5} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ResumeBroadcast",
    file: "app/(staff)/staff/_components/mailings/MailingButtons.tsx",
    variants: [
      {
        label: "Beside what says a broadcast stopped before it had all gone",
        render: () => (
          <StaffPage as="div">
            <ResumeBroadcastExample id={7} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "StopMailing",
    file: "app/(staff)/staff/_components/mailings/MailingButtons.tsx",
    variants: [
      {
        label: "Beside Delete draft",
        render: () => (
          <StaffPage as="div">
            <MailingButtonsExample id={6} />
          </StaffPage>
        ),
      },
    ],
  },
];
