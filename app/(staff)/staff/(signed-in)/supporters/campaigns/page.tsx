import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { now } from "@/lib/now";
import { listCampaignSummaries } from "@/lib/campaigns/campaigns.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { stripsOnPage } from "@/lib/notifications/records.server";
import { campaignReplies } from "@/lib/campaigns/reply-notifications.server";
import PageStrips from "../../../_components/oversight/PageStrips";
import { watchCampaignNow } from "../../../_components/campaigns/actions";
import CampaignsOverview from "../../../_components/campaigns/CampaignsOverview";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { campaignsCopy } from "../../../_components/campaigns/copy";

export const metadata: Metadata = { title: campaignsCopy.campaigns.title };

/**
 * Every campaign, each under the month of its most recent letter, under
 * what waits on them for someone. New campaign makes one with no code.
 */
export default async function CampaignsPage() {
  const { organisation } = await requireStaff("supporters/campaigns");
  const campaigns = await listCampaignSummaries();
  return (
    <Page
      kind="month-list"
      head={
        <PageHead
          intro={campaignsCopy.campaigns.intro}
          action={
            <ButtonLink variant="primary" fit href={staffHref.newCampaign}>
              {campaignsCopy.campaignForm.newTitle}
            </ButtonLink>
          }
        >
          {campaignsCopy.campaigns.title}
        </PageHead>
      }
      strips={
        <PageStrips
          shown={stripsOnPage("supporters/campaigns", [campaignReplies])}
          watch={{ campaign: watchCampaignNow }}
        />
      }
    >
      <CampaignsOverview organisation={organisation} campaigns={campaigns} now={now().toISOString()} />
    </Page>
  );
}
