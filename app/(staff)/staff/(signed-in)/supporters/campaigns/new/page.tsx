import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { listAsks } from "@/lib/asks/records.server";
import { deleteCampaignNow, newCampaign } from "../../../../_components/campaigns/actions";
import CampaignForm from "../../../../_components/campaigns/CampaignForm";
import Page from "../../../../_components/ui/Page";
import PageHead from "../../../../_components/ui/PageHead";
import { campaignsCopy } from "../../../../_components/campaigns/copy";

const copy = campaignsCopy.campaignForm;

export const metadata: Metadata = { title: copy.newTitle };

/** New campaign: its title and ask, then its page, to write its letter. */
export default async function NewCampaignPage() {
  await requireStaff("supporters/campaigns");
  return (
    <Page kind="form" under="supporters/campaigns" here={copy.newTitle}>
      <PageHead>{copy.newTitle}</PageHead>
      <CampaignForm campaign={null} asks={await listAsks()} save={newCampaign} remove={deleteCampaignNow} />
    </Page>
  );
}
