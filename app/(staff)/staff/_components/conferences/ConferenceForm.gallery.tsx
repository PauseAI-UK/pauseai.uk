// ConferenceForm in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings
// and events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { ConferenceFormExample } from "./ConferenceForm.gallery.client";
import { exampleEditableConference, exampleEventChoices } from "./Conference.examples";

export const conferenceFormGallery: Example[] = [
  {
    name: "ConferenceForm",
    file: "app/(staff)/staff/_components/conferences/ConferenceForm.tsx",
    variants: [
      {
        label: "A new conference",
        render: () => (
          <StaffPage as="div">
            <ConferenceFormExample conference={null} events={exampleEventChoices} />
          </StaffPage>
        ),
      },
      {
        label: "One to edit: its events ticked, and two of its nights",
        render: () => (
          <StaffPage as="div">
            <ConferenceFormExample conference={exampleEditableConference} events={exampleEventChoices} />
          </StaffPage>
        ),
      },
      {
        label: "With no events to come on Luma",
        render: () => (
          <StaffPage as="div">
            <ConferenceFormExample conference={null} events={[]} />
          </StaffPage>
        ),
      },
    ],
  },
];
