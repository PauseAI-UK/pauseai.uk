// AccountFacts in the component gallery (app/(tools)/gallery/), in the staff admin
// group (app/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import type { StaffAccount } from "@/lib/accounts/staff-accounts.server";
import StaffPage from "../ui/StaffPage";
import AccountFacts from "./AccountFacts";

const ALEX: StaffAccount = {
  email: "alex@pauseai.uk",
  name: "Alex Doe",
  permissions: ["supporters"],
  addedBy: "admin@pauseai.uk",
  addedAt: new Date("2026-08-23T10:00:00Z"),
  lastLoginAt: new Date("2026-10-22T08:00:00Z"),
  lastSeenAt: new Date("2026-10-22T09:15:00Z"),
  sessions: 2,
  gmailConnectedAt: new Date("2026-10-21T09:00:00Z"),
  dealsWith: ["broadcasts"],
};

/** Someone whose first login added them, never seen since, with no Gmail. */
const NEW: StaffAccount = {
  ...ALEX,
  email: "sam@pauseai.uk",
  name: null,
  addedBy: "login",
  lastLoginAt: null,
  lastSeenAt: null,
  gmailConnectedAt: null,
};

const removed = async () => ({ ok: true as const });

export const accountFactsGallery: Example[] = [
  {
    name: "AccountFacts",
    file: "app/(staff)/staff/_components/accounts/AccountFacts.tsx",
    variants: [
      {
        label: "Added by an admin, logged in, Gmail connected; Remove pressed twice",
        render: () => (
          <StaffPage as="div">
            <AccountFacts account={ALEX} remove={removed} />
          </StaffPage>
        ),
      },
      {
        label: "Added by their first login, never logged in since, no Gmail",
        render: () => (
          <StaffPage as="div">
            <AccountFacts account={NEW} remove={removed} />
          </StaffPage>
        ),
      },
    ],
  },
];
