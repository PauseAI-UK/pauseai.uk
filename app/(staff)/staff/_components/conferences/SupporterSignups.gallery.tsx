// SupporterSignups in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import SupporterSignups, { BedTag, NightsHeading, SignupNights } from "./SupporterSignups";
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
            <SupporterSignups signups={exampleSupporterSignups} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "BedTag",
    file: "app/(staff)/staff/_components/conferences/SupporterSignups.tsx",
    variants: [
      {
        label: "Waiting, approved and declined",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "flex", gap: "var(--space-2)" }}>
              <BedTag bed="waiting" />
              <BedTag bed="approved" />
              <BedTag bed="declined" />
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
                <SignupNights bed="approved" nights={OFFERS} offers={OFFERS} />
              </span>
              <span>
                <SignupNights bed="approved" nights={[OFFERS[0], OFFERS[2]]} offers={OFFERS} />
              </span>
              <span>
                <SignupNights bed="approved" nights={null} offers={OFFERS} />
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
        label: "Three nights, one needing no beds",
        render: () => (
          <StaffPage as="div">
            <table>
              <thead>
                <tr>
                  <NightsHeading offers={OFFERS} beds={{ [OFFERS[0]]: 2, [OFFERS[2]]: 1 }} />
                </tr>
              </thead>
            </table>
          </StaffPage>
        ),
      },
    ],
  },
];
