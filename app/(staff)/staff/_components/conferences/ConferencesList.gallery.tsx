// ConferencesList in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings
// and events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import ConferencesList from "./ConferencesList";
import { exampleConferenceNow, exampleConferences } from "./Conference.examples";

export const conferencesListGallery: Example[] = [
  {
    name: "ConferencesList",
    file: "app/(staff)/staff/_components/conferences/ConferencesList.tsx",
    variants: [
      {
        label: "One with no events yet, and one under its month, with how many are going to each event",
        render: () => (
          <StaffPage as="div">
            <ConferencesList
              organisation={DEFAULT_ORGANISATION}
              conferences={exampleConferences}
              now={exampleConferenceNow.toISOString()}
            />
          </StaffPage>
        ),
      },
      {
        label: "With none",
        render: () => (
          <StaffPage as="div">
            <ConferencesList
              organisation={DEFAULT_ORGANISATION}
              conferences={[]}
              now={exampleConferenceNow.toISOString()}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
