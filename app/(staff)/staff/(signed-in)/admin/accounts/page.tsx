import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { listStaffAccounts } from "@/lib/accounts/staff-accounts.server";
import { accountsSearch } from "@/lib/accounts/list-search";
import { saveStaffAccountNow } from "../../../_components/accounts/actions";
import AccountsNotice from "../../../_components/accounts/AccountsNotice";
import StaffAccountsTable, { AddStaff } from "../../../_components/accounts/StaffAccountsTable";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { accountsCopy } from "../../../_components/accounts/copy";

/** Who may use the staff pages, what each may do and is notified about, each a link to their page, for admins. */
export const metadata: Metadata = { title: accountsCopy.accounts.title };

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ notice?: string; sort?: string; dir?: string }>;
}) {
  await requireStaff("admin/accounts");
  const { notice, sort } = accountsSearch(await searchParams);
  const accounts = await listStaffAccounts(sort);
  return (
    <Page kind="list">
      <PageHead intro={accountsCopy.accounts.intro} action={<AddStaff accounts={accounts} add={saveStaffAccountNow} />}>
        {accountsCopy.accounts.title}
      </PageHead>
      <AccountsNotice notice={notice} />
      <StaffAccountsTable accounts={accounts} sort={sort} />
    </Page>
  );
}
