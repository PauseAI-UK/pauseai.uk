import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { broadcastsPage } from "@/lib/broadcasts/pages.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { waitingOf } from "@/lib/email/notify.server";
import BroadcastsOverview from "../../_components/broadcasts/BroadcastsOverview";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

export const metadata: Metadata = { title: broadcastsCopy.broadcastPages.title };

/**
 * Broadcasts, emails and texts to supporters, together, each with replies
 * waiting marked. New broadcast asks
 * which Consent it goes under, as that says how it goes and what it's about.
 */
export default async function BroadcastsPage() {
  const { email } = await requireStaff("supporters");
  const [overview, waiting] = await Promise.all([broadcastsPage(), waitingOf("broadcast-replies", email)]);
  return (
    <Page kind="month-list">
      <PageHead
        intro={broadcastsCopy.broadcastPages.intro}
        action={
          <ButtonLink variant="primary" fit href="/staff/broadcasts/new">
            {broadcastsCopy.broadcastPages.newBroadcast}
          </ButtonLink>
        }
      >
        {broadcastsCopy.broadcastPages.title}
      </PageHead>
      <BroadcastsOverview {...overview} waiting={waiting} />
    </Page>
  );
}
