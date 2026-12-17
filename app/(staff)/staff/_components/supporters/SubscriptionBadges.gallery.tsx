// SubscriptionBadges in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff supporters group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-supporters.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import StaffPage from "../ui/StaffPage";
import SubscriptionBadges from "./SubscriptionBadges";
import { exampleSupporterRows } from "./SupportersTable.examples";

const { consent } = PAUSEAI_UK_ORGANISATION;

export const subscriptionBadgesGallery: Example[] = [
  {
    name: "SubscriptionBadges",
    file: "app/(staff)/staff/_components/supporters/SubscriptionBadges.tsx",
    variants: [
      {
        label: "Agreed on their letter, unsubscribed from the calendar's emails",
        render: () => (
          <StaffPage as="div">
            <SubscriptionBadges permissions={exampleSupporterRows[0].permissions} consent={consent} />
          </StaffPage>
        ),
      },
      {
        label: "On the calendar; can't be sure of the updates",
        render: () => (
          <StaffPage as="div">
            <SubscriptionBadges permissions={exampleSupporterRows[1].permissions} consent={consent} />
          </StaffPage>
        ),
      },
      {
        label: "The same, at an organisation whose one list is Updates, by email",
        render: () => (
          <StaffPage as="div">
            <SubscriptionBadges
              permissions={exampleSupporterRows[1].permissions}
              consent={ALLIANCE_ORGANISATION.consent}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
