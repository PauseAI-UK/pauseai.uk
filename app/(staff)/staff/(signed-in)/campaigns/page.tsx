import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { now } from "@/lib/now";
import { listCampaignSummaries } from "@/lib/campaigns/campaigns.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import CampaignsOverview from "../../_components/campaigns/CampaignsOverview";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { campaignsCopy } from "../../_components/campaigns/copy";

export const metadata: Metadata = { title: campaignsCopy.campaigns.title };

/** Every campaign, each under the month of its most recent letter. New campaign makes one with no code. */
export default async function CampaignsPage() {
  await requireStaff("supporters");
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
      <CampaignsOverview campaigns={await listCampaignSummaries()} now={now().toISOString()} />
    </Page>
  );
}
