import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { now } from "@/lib/now";
import { listCampaignSummaries } from "@/lib/campaigns/campaigns.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { stripsOf } from "@/lib/email/notify.server";
import { copiesBounced } from "@/lib/letters/held-replies.server";
import { dismissNotificationNow } from "../../_components/oversight/actions";
import NotificationStrips from "../../_components/email/NotificationStrips";
import CampaignsOverview from "../../_components/campaigns/CampaignsOverview";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { campaignsCopy } from "../../_components/campaigns/copy";

export const metadata: Metadata = { title: campaignsCopy.campaigns.title };

/**
 * A strip for supporters' copies that bounced, if any did; then every
 * campaign, each under the month of its most recent letter. New campaign
 * makes one with no code.
 */
export default async function CampaignsPage() {
  const { email } = await requireStaff("supporters");
  const [campaigns, strips] = await Promise.all([listCampaignSummaries(), stripsOf([copiesBounced], email)]);
  return (
    <Page kind="month-list">
      <PageHead
        intro={campaignsCopy.campaigns.intro}
        action={
          <ButtonLink variant="primary" fit href="/staff/campaigns/new">
            {campaignsCopy.campaignForm.newTitle}
          </ButtonLink>
        }
      >
        {campaignsCopy.campaigns.title}
      </PageHead>
      <NotificationStrips strips={strips} dismiss={dismissNotificationNow} />
      <CampaignsOverview campaigns={campaigns} now={now().toISOString()} />
    </Page>
  );
}
