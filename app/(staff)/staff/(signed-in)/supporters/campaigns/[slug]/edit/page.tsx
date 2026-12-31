import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { listAsks } from "@/lib/asks/records.server";
import { found } from "@/lib/found";
import { campaignToEdit } from "@/lib/campaigns/made-campaigns.server";
import { deleteCampaignNow, saveCampaign } from "../../../../../_components/campaigns/actions";
import CampaignForm from "../../../../../_components/campaigns/CampaignForm";
import Page from "../../../../../_components/ui/Page";
import PageHead from "../../../../../_components/ui/PageHead";
import { asksCopy } from "@/lib/asks/copy";
import { campaignsCopy } from "../../../../../_components/campaigns/copy";

const copy = campaignsCopy.campaignForm;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("supporters/campaigns");
  return { title: copy.editTitle(found(await campaignToEdit((await params).slug)).title) };
}

/** A campaign staff made, to change or delete. */
export default async function EditCampaignPage({ params }: Params) {
  await requireStaff("supporters/campaigns");
  const campaign = found(await campaignToEdit((await params).slug));
  return (
    <Page
      kind="form"
      under="supporters/campaigns"
      via={[{ href: staffHref.campaign(campaign.slug), label: campaign.title }]}
      here={asksCopy.asks.edit}
    >
      <PageHead>{copy.editTitle(campaign.title)}</PageHead>
      <CampaignForm campaign={campaign} asks={await listAsks()} save={saveCampaign} remove={deleteCampaignNow} />
    </Page>
  );
}
