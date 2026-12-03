// ConferenceView in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import { EmailGoingExample } from "../broadcasts/BroadcastSupporters.gallery.client";
import { WatchingExample } from "../email/Watching.gallery.client";
import StaffPage from "../ui/StaffPage";
import ConferenceView from "./ConferenceView";
import { exampleConference, exampleConferenceEmpty, exampleConferenceNow } from "./Conference.examples";

export const conferenceViewGallery: Example[] = [
  {
    name: "ConferenceView",
    file: "app/(staff)/staff/_components/conferences/ConferenceView.tsx",
    variants: [
      {
        label: "Its events, one needing approval, with the button to email everyone going",
        render: () => (
          <StaffPage as="div">
            <ConferenceView
              conference={exampleConference}
              now={exampleConferenceNow}
              people
              watch={<WatchingExample />}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
      {
        label: "For staff who don't see supporters: no button to email them",
        render: () => (
          <StaffPage as="div">
            <ConferenceView
              conference={exampleConference}
              now={exampleConferenceNow}
              people={false}
              watch={null}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
      {
        label: "Just made: no events, and no beds",
        render: () => (
          <StaffPage as="div">
            <ConferenceView
              conference={exampleConferenceEmpty}
              now={exampleConferenceNow}
              people
              watch={null}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
