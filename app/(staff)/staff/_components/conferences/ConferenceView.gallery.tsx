// ConferenceView in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import { EmailGoingExample } from "../broadcasts/BroadcastSupporters.gallery.client";
import StaffPage from "../ui/StaffPage";
import ConferenceView from "./ConferenceView";
import {
  exampleConference,
  exampleConferenceEmpty,
  exampleConferenceNow,
  exampleSignupCounts,
  exampleSignupsPage,
  exampleWaitingStrip,
} from "./Conference.examples";
import { NotificationStripsExample } from "../email/NotificationStrips.gallery.client";

export const conferenceViewGallery: Example[] = [
  {
    name: "ConferenceView",
    file: "app/(staff)/staff/_components/conferences/ConferenceView.tsx",
    variants: [
      {
        label:
          "Its events, one needing approval, with the button to email everyone going, a strip for the people waiting for a place, and its sign-ups, each waiting with Review",
        render: () => (
          <StaffPage as="div">
            <ConferenceView
              conference={exampleConference}
              now={exampleConferenceNow}
              counts={exampleSignupCounts}
              people
              signups={exampleSignupsPage}
              placesWaiting={2}
              strips={<NotificationStripsExample strips={[exampleWaitingStrip]} />}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
      {
        label: "For staff who don't see supporters: no button to email them, and no sign-ups",
        render: () => (
          <StaffPage as="div">
            <ConferenceView
              conference={exampleConference}
              now={exampleConferenceNow}
              counts={exampleSignupCounts}
              people={false}
              signups={null}
              placesWaiting={0}
              strips={null}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
      {
        label: "Just made: no events, no beds, and nobody signed up",
        render: () => (
          <StaffPage as="div">
            <ConferenceView
              conference={exampleConferenceEmpty}
              now={exampleConferenceNow}
              counts={exampleSignupCounts}
              people
              signups={{ ...exampleSignupsPage, signups: [], total: 0 }}
              placesWaiting={0}
              strips={null}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
