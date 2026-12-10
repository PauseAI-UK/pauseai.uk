"use client";

// AccountFacts' examples that log what Remove does (AccountFacts.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { Logged, loggedDone } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import type { StaffAccount } from "@/lib/accounts/staff-accounts.server";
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

/** An account, Remove logged; `added` says whether an admin added it, logged in since, with Gmail, or its first login did. */
export function AccountFactsExample({ added }: { added: "by an admin" | "by login" }) {
  return (
    <Logged>
      {(log) => (
        <AccountFacts
          organisation={DEFAULT_ORGANISATION}
          account={added === "by an admin" ? ALEX : NEW}
          remove={loggedDone(log, "removeStaffAccount")}
        />
      )}
    </Logged>
  );
}
