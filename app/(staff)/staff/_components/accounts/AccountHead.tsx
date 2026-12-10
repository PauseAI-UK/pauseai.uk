import type { Organisation } from "@/lib/organisations";
import type { StaffAccount } from "@/lib/accounts/staff-accounts.server";
import PageHead from "../ui/PageHead";
import StaffMember from "../ui/StaffMember";
import When from "../ui/When";
import { accountsCopy } from "./copy";

/**
 * A staff member's page's head: their address, and under it their name,
 * from their Google account, if they've logged in with it, and when they
 * were last seen, if ever.
 */
export default function AccountHead({ account, organisation }: { account: StaffAccount; organisation: Organisation }) {
  return (
    <PageHead
      intro={
        <>
          {account.name && `${account.name} · `}
          {accountsCopy.account.lastSeen}{" "}
          {account.lastSeenAt ? (
            <When organisation={organisation} at={account.lastSeenAt} />
          ) : (
            accountsCopy.accounts.never
          )}
        </>
      }
    >
      <StaffMember email={account.email} />
    </PageHead>
  );
}
