import type { Metadata } from "next";
import { listBlocks } from "@/lib/oversight/blocks.server";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { addressBlocked } from "@/lib/email/address-notifications.server";
import { stripsOf } from "@/lib/email/notify.server";
import { emailsSearch } from "@/lib/email/list-search";
import { ADDRESSES_TO_FIX_LIST } from "@/lib/email/list-search";
import { type ParamValue } from "@/lib/list-params";
import { dismissNotificationNow, unblockAddress } from "../../../_components/oversight/actions";
import NotificationStrips from "../../../_components/email/NotificationStrips";
import EmailBlockFilters from "../../../_components/email/EmailBlockFilters";
import BlocksTable from "../../../_components/oversight/BlocksTable";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { politiciansCopy } from "../../../_components/politicians/copy";

export const metadata: Metadata = { title: politiciansCopy.addressesToFix.title };

/**
 * What waits on politicians' addresses for someone, a strip for each one
 * blocked while theirs; then the blocked addresses. The letters they name
 * lead to them only with `supporters`.
 */
export default async function MpEmailsPage({
  searchParams,
}: {
  searchParams: Promise<Partial<Record<string, ParamValue>>>;
}) {
  const staff = await requireStaff();
  const letterLinks = canSeeSupporters(staff);
  const { search, page, filter } = emailsSearch(await searchParams);
  const [list, strips] = await Promise.all([
    listBlocks("politicians", filter, page),
    stripsOf([addressBlocked], staff.email),
  ]);
  return (
    <Page kind="list">
      <PageHead intro={politiciansCopy.addressesToFix.intro}>{politiciansCopy.addressesToFix.title}</PageHead>
      <NotificationStrips strips={strips} dismiss={dismissNotificationNow} />
      <EmailBlockFilters search={search} numbers={false} action={ADDRESSES_TO_FIX_LIST.path} />
      <BlocksTable
        list={list}
        of={ADDRESSES_TO_FIX_LIST}
        search={search}
        page={page}
        unblock={unblockAddress}
        letterLinks={letterLinks}
      />
    </Page>
  );
}
