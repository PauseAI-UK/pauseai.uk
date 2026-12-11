// AccountHead in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff admin
// group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-admin.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import type { StaffAccount } from "@/lib/accounts/staff-accounts.server";
import AccountHead from "./AccountHead";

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
  dealsWith: ["supporters/broadcasts"],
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

export const accountHeadGallery: Example[] = [
  {
    name: "AccountHead",
    file: "app/(staff)/staff/_components/accounts/AccountHead.tsx",
    variants: [
      {
        label: "Their name, address and when last seen",
        render: () => <AccountHead organisation={DEFAULT_ORGANISATION} account={ALEX} />,
      },
      {
        label: "No name yet, never seen",
        render: () => <AccountHead organisation={DEFAULT_ORGANISATION} account={NEW} />,
      },
    ],
  },
];
