import type { Metadata } from "next";
import { keepsPoliticianThreads } from "@/lib/letters/one-off";
import { gmailAccount } from "@/lib/email/gmail-accounts.server";
import { isLettersInboxAddress } from "@/lib/letters/letters-inbox.server";
import { listSessions, requireStaff } from "@/lib/accounts/auth.server";
import { firstOf, type ParamValue } from "@/lib/list-params";
import { staffNameOf } from "@/lib/organisation-names";
import { BROADCAST_SENDER } from "@/lib/broadcasts/broadcasts";
import { notificationChoices } from "@/lib/accounts/deals-with.server";
import { disconnectMyGmail, setMyNotifications } from "../../_components/accounts/actions";
import MyGmail from "../../_components/email/MyGmail";
import StaffSessions from "../../_components/accounts/StaffSessions";
import NotificationsCard from "../../_components/accounts/NotificationsCard";
import Grid, { Column } from "../../_components/ui/Grid";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import StaffMember from "../../_components/ui/StaffMember";
import { accountsCopy } from "../../_components/accounts/copy";

export const metadata: Metadata = { title: accountsCopy.me.title };

/**
 * Your own page, from your address in the navigation: your address, then
 * your notifications; and beside them your Gmail, and where you're logged
 * in, with the way to log out of them all.
 */
export default async function MePage({ searchParams }: { searchParams: Promise<Record<string, ParamValue>> }) {
  const { email, token, permissions, organisation } = await requireStaff("me");
  const [account, sessions, choices] = await Promise.all([
    gmailAccount(email),
    listSessions(email, token),
    notificationChoices(email, permissions),
  ]);
  return (
    <Page kind="board">
      <PageHead intro={<StaffMember email={email} />}>{accountsCopy.me.title}</PageHead>
      <Grid>
        <NotificationsCard {...choices} save={setMyNotifications} />
        <Column span={2}>
          <MyGmail
            me={email}
            lettersInbox={isLettersInboxAddress(email)}
            account={account}
            outcome={firstOf((await searchParams).gmail)}
            disconnect={disconnectMyGmail}
            keepsThreads={keepsPoliticianThreads(email)}
            sendsBroadcasts={email === BROADCAST_SENDER.email}
          />
          <StaffSessions sessions={sessions} staffName={staffNameOf(organisation)} />
        </Column>
      </Grid>
    </Page>
  );
}
