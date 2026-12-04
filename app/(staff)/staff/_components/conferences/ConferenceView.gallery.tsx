// ConferenceView and its band in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { ReactNode } from "react";
import type { Example } from "@/app/(tools)/gallery/_components/types";
import { EmailGoingExample } from "../broadcasts/BroadcastSupporters.gallery.client";
import Page from "../ui/Page";
import StaffPage from "../ui/StaffPage";
import ConferenceView, { ConferenceBand } from "./ConferenceView";
import {
  exampleConference,
  exampleConferenceEmpty,
  exampleConferenceNow,
  exampleSignupCounts,
  exampleSignupsPage,
  exampleWaitingStrip,
} from "./Conference.examples";
import { NotificationStripsExample } from "../email/NotificationStrips.gallery.client";

type Props = Parameters<typeof ConferenceBand>[0] & Parameters<typeof ConferenceView>[0];

/** A conference's page as its frame lays it out: the band, any `strips` under it, then the rest. */
function Example({ strips = null, ...props }: Props & { strips?: ReactNode }) {
  return (
    <StaffPage as="div">
      <Page kind="record" head={<ConferenceBand {...props} />} strips={strips}>
        <ConferenceView {...props} />
      </Page>
    </StaffPage>
  );
}

export const conferenceViewGallery: Example[] = [
  {
    name: "ConferenceView",
    file: "app/(staff)/staff/_components/conferences/ConferenceView.tsx",
    variants: [
      {
        label:
          "Its events, one needing approval, with the button to email everyone going, a strip for the people waiting for a place, and its sign-ups, each waiting with Review",
        render: () => (
          <Example
            conference={exampleConference}
            now={exampleConferenceNow}
            counts={exampleSignupCounts}
            people
            signups={exampleSignupsPage}
            placesWaiting={2}
            strips={<NotificationStripsExample strips={[exampleWaitingStrip]} />}
            broadcast={<EmailGoingExample />}
          />
        ),
      },
      {
        label: "For staff who don't see supporters: no button to email them, and no sign-ups",
        render: () => (
          <Example
            conference={exampleConference}
            now={exampleConferenceNow}
            counts={exampleSignupCounts}
            people={false}
            signups={null}
            placesWaiting={0}
            broadcast={<EmailGoingExample />}
          />
        ),
      },
      {
        label: "Just made: no events, no beds, and nobody signed up",
        render: () => (
          <Example
            conference={exampleConferenceEmpty}
            now={exampleConferenceNow}
            counts={exampleSignupCounts}
            people
            signups={{ ...exampleSignupsPage, signups: [], total: 0 }}
            placesWaiting={0}
            broadcast={<EmailGoingExample />}
          />
        ),
      },
    ],
  },
  {
    name: "ConferenceBand",
    file: "app/(staff)/staff/_components/conferences/ConferenceView.tsx",
    variants: [
      {
        label: "For staff who don't see supporters: those waiting for a place counted, with no way to their review",
        render: () => (
          <StaffPage as="div">
            <ConferenceBand
              conference={exampleConference}
              counts={exampleSignupCounts}
              people={false}
              placesWaiting={2}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
