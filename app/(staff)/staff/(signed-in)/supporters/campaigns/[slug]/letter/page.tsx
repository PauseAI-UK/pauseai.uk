import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { campaignWriterData, openDraft } from "@/lib/campaigns/campaign-letters.server";
import { found } from "@/lib/found";
import { getCampaignSummary } from "@/lib/campaigns/campaigns.server";
import { siteCampaign } from "@/lib/campaigns/made-campaigns.server";
import { mailingsCopy } from "@/lib/mailings/copy";
import {
  discardCampaignLetter,
  publishCampaignLetter,
  saveCampaignLetter,
} from "../../../../../_components/campaigns/actions";
import CampaignLetterWriter from "../../../../../_components/campaigns/CampaignLetterWriter";
import Page from "../../../../../_components/ui/Page";
import { campaignsCopy } from "../../../../../_components/campaigns/copy";

const copy = campaignsCopy.campaigns;

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("supporters/campaigns");
  return { title: found(await getCampaignSummary((await params).slug)).title };
}

/**
 * Writing a campaign's letter: its draft, opened as a copy of the latest
 * version if there's none, for a campaign in the code or one staff made.
 */
export default async function CampaignLetterPage({ params }: Params) {
  const { email } = await requireStaff("supporters/campaigns");
  const { slug } = await params;
  found(await siteCampaign(slug));
  const campaign = found(await getCampaignSummary(slug));
  const [draft, data] = await Promise.all([
    openDraft(slug, email, mailingsCopy.mailingPages.greeting),
    campaignWriterData(),
  ]);
  return (
    <Page
      kind="record"
      under="supporters/campaigns"
      via={[{ href: staffHref.campaign(slug), label: campaign.title }]}
      here={copy.editLetter}
    >
      <CampaignLetterWriter
        title={campaign.title}
        draft={draft}
        mps={data.mps}
        asks={data.asks}
        conditions={data.conditions}
        actions={{
          save: saveCampaignLetter,
          publish: publishCampaignLetter.bind(null, slug),
          discard: discardCampaignLetter.bind(null, slug),
        }}
      />
    </Page>
  );
}
