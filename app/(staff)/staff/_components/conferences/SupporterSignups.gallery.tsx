// SupporterSignups in the component gallery (app/(tools)/gallery/), in the staff mailings
// and events group (app/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import SupporterSignups, { BedTag, SignupNights } from "./SupporterSignups";
import { exampleSupporterSignups } from "./Conference.examples";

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
        label: "Nights sent, and a bed approved with none sent yet",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "grid", gap: "var(--space-2)" }}>
              <span>
                <SignupNights bed="approved" nights={["2027-02-26", "2027-02-27"]} />
              </span>
              <span>
                <SignupNights bed="approved" nights={null} />
              </span>
            </div>
          </StaffPage>
        ),
      },
    ],
  },
];
