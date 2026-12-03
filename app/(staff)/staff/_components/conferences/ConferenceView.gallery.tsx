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
  exampleWaiting,
} from "./Conference.examples";

/** Approve and Decline, which do nothing here. */
const decide = async () => ({ ok: true as const });

export const conferenceViewGallery: Example[] = [
  {
    name: "ConferenceView",
    file: "app/(staff)/staff/_components/conferences/ConferenceView.tsx",
    variants: [
      {
        label:
          "Its events, one needing approval, with the button to email everyone going, the people waiting for a decision, and its sign-ups",
        render: () => (
          <StaffPage as="div">
            <ConferenceView
              conference={exampleConference}
              now={exampleConferenceNow}
              counts={exampleSignupCounts}
              people
              signups={exampleSignupsPage}
              waiting={exampleWaiting}
              decide={decide}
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
              waiting={null}
              decide={decide}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
      {
        label: "Just made: no events, no beds, nobody waiting and nobody signed up",
        render: () => (
          <StaffPage as="div">
            <ConferenceView
              conference={exampleConferenceEmpty}
              now={exampleConferenceNow}
              counts={exampleSignupCounts}
              people
              signups={{ ...exampleSignupsPage, signups: [], total: 0 }}
              waiting={[]}
              decide={decide}
              broadcast={<EmailGoingExample />}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
