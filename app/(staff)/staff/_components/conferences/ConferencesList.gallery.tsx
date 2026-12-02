// ConferencesList in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import ConferencesList from "./ConferencesList";
import { exampleConferences } from "./Conference.examples";

export const conferencesListGallery: Example[] = [
  {
    name: "ConferencesList",
    file: "app/(staff)/staff/_components/conferences/ConferencesList.tsx",
    variants: [
      {
        label: "One with no events yet, and one with its days",
        render: () => (
          <StaffPage as="div">
            <ConferencesList conferences={exampleConferences} />
          </StaffPage>
        ),
      },
      {
        label: "With none",
        render: () => (
          <StaffPage as="div">
            <ConferencesList conferences={[]} />
          </StaffPage>
        ),
      },
    ],
  },
];
