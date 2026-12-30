// ConferenceView, under its band, in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff mailings
// and events group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-mailings-events.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { ReactNode } from "react";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { EmailGoingExample } from "../broadcasts/BroadcastSupporters.gallery.client";
import Page from "../ui/Page";
import StaffPage from "../ui/StaffPage";
import ConferenceView, { ConferenceBand } from "./ConferenceView";
import {
  exampleConference,
  exampleConferenceEmpty,
  exampleSignupCounts,
  exampleSignupsPage,
  exampleWaitingStrip,
} from "./Conference.examples";
import { NotificationStripsExample } from "../notifications/NotificationStrips.gallery.client";

type Props = Parameters<typeof ConferenceBand>[0] & Parameters<typeof ConferenceView>[0];

/** The example conference, as one the code has a public page for, as most conferences staff open will be. */
const withPage = { ...exampleConference, slug: "pausecon-uk-2027" };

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
            organisation={DEFAULT_ORGANISATION}
            conference={withPage}
            counts={exampleSignupCounts}
            signups={exampleSignupsPage}
            placesWaiting={2}
            strips={<NotificationStripsExample strips={[exampleWaitingStrip]} />}
            broadcast={<EmailGoingExample />}
          />
        ),
      },
      {
        label: "Just made: no events, no beds, and nobody signed up",
        render: () => (
          <Example
            organisation={DEFAULT_ORGANISATION}
            conference={exampleConferenceEmpty}
            counts={exampleSignupCounts}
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
        label: "Those waiting for a place and for a bed counted, each leading to the review",
        render: () => (
          <StaffPage as="div">
            <ConferenceBand
              organisation={DEFAULT_ORGANISATION}
              conference={withPage}
              counts={exampleSignupCounts}
              placesWaiting={2}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
