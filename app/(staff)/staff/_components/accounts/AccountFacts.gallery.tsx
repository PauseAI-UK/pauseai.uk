// AccountFacts in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff admin
// group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { AccountFactsExample } from "./AccountFacts.gallery.client";

export const accountFactsGallery: Example[] = [
  {
    name: "AccountFacts",
    file: "app/(staff)/staff/_components/accounts/AccountFacts.tsx",
    variants: [
      {
        label: "Added by an admin, logged in, Gmail connected; Remove pressed twice",
        render: () => (
          <StaffPage as="div">
            <AccountFactsExample added="by an admin" />
          </StaffPage>
        ),
      },
      {
        label: "Added by their first login, never logged in since, no Gmail",
        render: () => (
          <StaffPage as="div">
            <AccountFactsExample added="by login" />
          </StaffPage>
        ),
      },
    ],
  },
];
