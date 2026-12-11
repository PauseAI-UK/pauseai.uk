// SupporterSignups in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff mailings
// and events group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-mailings-events.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import SupporterSignups, {
  BedMark,
  GroupHeading,
  NightsHeading,
  NightsTotal,
  SignupNights,
  StatusMark,
} from "./SupporterSignups";
import { exampleSupporterSignups } from "./Conference.examples";

/** The nights a conference offers beds for. */
const OFFERS = ["2027-02-26", "2027-02-27", "2027-02-28"];

export const supporterSignupsGallery: Example[] = [
  {
    name: "SupporterSignups",
    file: "app/(staff)/staff/_components/conferences/SupporterSignups.tsx",
    variants: [
      {
        label: "A supporter's sign-ups: a bed approved with nights sent, and one with no bed asked for",
        render: () => (
          <StaffPage as="div">
            <SupporterSignups organisation={DEFAULT_ORGANISATION} signups={exampleSupporterSignups} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "BedMark",
    file: "app/(staff)/staff/_components/conferences/SupporterSignups.tsx",
    variants: [
      {
        label: "Waiting, approved and declined",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <BedMark bed="waiting" />
              <BedMark bed="approved" />
              <BedMark bed="declined" />
            </div>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "GroupHeading",
    file: "app/(staff)/staff/_components/conferences/SupporterSignups.tsx",
    variants: [
      {
        label: "The events' and the accommodation's",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "flex", gap: "var(--space-4)" }}>
              <GroupHeading of="events" />
              <GroupHeading of="accommodation" />
            </div>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "StatusMark",
    file: "app/(staff)/staff/_components/conferences/SupporterSignups.tsx",
    variants: [
      {
        label: "Each colour's mark: green, blue, amber, red, and none",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <StatusMark tone="green" words="Going" />
              <StatusMark tone="blue" words="Awaiting approval" />
              <StatusMark tone="amber" words="Waitlisted" />
              <StatusMark tone="red" words="Not on Luma" />
              <StatusMark tone={undefined} words="Declined" />
            </div>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "SignupNights",
    file: "app/(staff)/staff/_components/conferences/SupporterSignups.tsx",
    variants: [
      {
        label: "Every night sent, nights with a gap, and a bed approved with none sent yet",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "grid", gap: "var(--space-2)" }}>
              <span>
                <SignupNights organisation={DEFAULT_ORGANISATION} bed="approved" nights={OFFERS} offers={OFFERS} />
              </span>
              <span>
                <SignupNights
                  organisation={DEFAULT_ORGANISATION}
                  bed="approved"
                  nights={[OFFERS[0], OFFERS[2]]}
                  offers={OFFERS}
                />
              </span>
              <span>
                <SignupNights organisation={DEFAULT_ORGANISATION} bed="approved" nights={null} offers={OFFERS} />
              </span>
            </div>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "NightsHeading",
    file: "app/(staff)/staff/_components/conferences/SupporterSignups.tsx",
    variants: [
      {
        label: "Three nights",
        render: () => (
          <StaffPage as="div">
            <table>
              <thead>
                <tr>
                  <NightsHeading organisation={DEFAULT_ORGANISATION} offers={OFFERS} />
                </tr>
              </thead>
            </table>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "NightsTotal",
    file: "app/(staff)/staff/_components/conferences/SupporterSignups.tsx",
    variants: [
      {
        label: "Three nights, one needing no beds",
        render: () => (
          <StaffPage as="div">
            <NightsTotal offers={OFFERS} beds={{ [OFFERS[0]]: 2, [OFFERS[2]]: 1 }} />
          </StaffPage>
        ),
      },
    ],
  },
];
