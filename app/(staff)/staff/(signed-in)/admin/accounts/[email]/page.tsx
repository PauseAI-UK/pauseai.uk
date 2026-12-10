import type { Metadata } from "next";
import { found } from "@/lib/found";
import { listSessions, requireStaff } from "@/lib/accounts/auth.server";
import { staffAccount } from "@/lib/accounts/staff-accounts.server";
import { notificationChoices } from "@/lib/accounts/deals-with.server";
import { accountFromPath, accountsSearch } from "@/lib/accounts/list-search";
import type { ParamValue } from "@/lib/list-params";
import {
  endStaffSessionsNow,
  removeStaffAccountNow,
  setPermissionsNow,
  setNotificationsNow,
} from "../../../../_components/accounts/actions";
import AccountFacts from "../../../../_components/accounts/AccountFacts";
import AccountHead from "../../../../_components/accounts/AccountHead";
import AccountPermissions from "../../../../_components/accounts/AccountPermissions";
import AccountsNotice from "../../../../_components/accounts/AccountsNotice";
import NotificationsCard from "../../../../_components/accounts/NotificationsCard";
import StaffSessions from "../../../../_components/accounts/StaffSessions";
import Grid, { Column } from "../../../../_components/ui/Grid";
import Page from "../../../../_components/ui/Page";

type Params = { params: Promise<{ email: string }>; searchParams: Promise<Record<string, ParamValue>> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("admin/accounts");
  return { title: found(await staffAccount(accountFromPath((await params).email))).email };
}

/**
 * A staff member's page, for admins, from the accounts page: their
 * address, and under it their name, if they've one, and when they were last
 * seen; then what they're notified
 * about, and what's emailed to them, for the admin to change; and beside
 * that their permissions, where they're logged in, with the way to log them
 * out of it all, and their account, with Remove.
 */
export default async function AccountPage({ params, searchParams }: Params) {
  const { organisation } = await requireStaff("admin/accounts");
  const account = found(await staffAccount(accountFromPath((await params).email)));
  const [choices, sessions] = await Promise.all([
    notificationChoices(account.email, account.permissions),
    listSessions(account.email),
  ]);
  return (
    <Page kind="board" under="admin/accounts" here={account.email}>
      <AccountHead organisation={organisation} account={account} />
      <AccountsNotice notice={accountsSearch(await searchParams).notice} />
      <Grid>
        <NotificationsCard {...choices} of={account.email} save={setNotificationsNow} />
        <Column span={2}>
          <AccountPermissions email={account.email} permissions={account.permissions} save={setPermissionsNow} />
          <StaffSessions
            organisation={organisation}
            sessions={sessions}
            of={{ email: account.email, end: endStaffSessionsNow }}
          />
          <AccountFacts organisation={organisation} account={account} remove={removeStaffAccountNow} />
        </Column>
      </Grid>
    </Page>
  );
}
