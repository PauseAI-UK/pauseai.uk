import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { found } from "@/lib/found";
import { getCampaignSummary } from "@/lib/campaigns/campaigns.server";
import { secondSendOf } from "@/lib/campaigns/second-send.server";
import { saveSecondSend } from "../../../../../_components/campaigns/actions";
import SecondSendForm from "../../../../../_components/campaigns/SecondSendForm";
import Page from "../../../../../_components/ui/Page";
import PageHead from "../../../../../_components/ui/PageHead";
import { campaignsCopy } from "../../../../../_components/campaigns/copy";

const copy = campaignsCopy.secondSend;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("supporters/campaigns");
  return { title: copy.formTitle(found(await getCampaignSummary((await params).slug)).title) };
}

/** A campaign's second send, to set, change or take away, for a campaign whose letter staff write. */
export default async function SecondSendPage({ params }: Params) {
  await requireStaff("supporters/campaigns");
  const { slug } = await params;
  const campaign = found(await getCampaignSummary(slug));
  const secondSend = found(await secondSendOf(slug));
  return (
    <Page
      kind="form"
      under="supporters/campaigns"
      via={[{ href: `/staff/supporters/campaigns/${slug}`, label: campaign.title }]}
      here={copy.title}
    >
      <PageHead>{copy.formTitle(campaign.title)}</PageHead>
      <SecondSendForm at={secondSend.at} opening={secondSend.opening} save={saveSecondSend.bind(null, slug)} />
    </Page>
  );
}
