import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { listAsks } from "@/lib/asks/records.server";
import { found } from "@/lib/found";
import { campaignToEdit } from "@/lib/mailings/made-campaigns.server";
import { deleteCampaignNow, saveCampaign } from "../../../../_components/mailings/actions";
import CampaignForm from "../../../../_components/mailings/CampaignForm";
import Page from "../../../../_components/ui/Page";
import PageHead from "../../../../_components/ui/PageHead";
import { mailingsCopy } from "../../../../_components/mailings/copy";
import { asksCopy } from "@/lib/asks/copy";

const copy = mailingsCopy.campaignForm;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("supporters");
  return { title: copy.editTitle(found(await campaignToEdit((await params).slug)).title) };
}

/** A campaign staff made, to change or delete. */
export default async function EditCampaignPage({ params }: Params) {
  await requireStaff("supporters");
  const campaign = found(await campaignToEdit((await params).slug));
  return (
    <Page
      kind="form"
      under="campaigns"
      via={[{ href: `/staff/campaigns/${campaign.slug}`, label: campaign.title }]}
      here={asksCopy.asks.edit}
    >
      <PageHead>{copy.editTitle(campaign.title)}</PageHead>
      <CampaignForm campaign={campaign} asks={await listAsks()} save={saveCampaign} remove={deleteCampaignNow} />
    </Page>
  );
}
