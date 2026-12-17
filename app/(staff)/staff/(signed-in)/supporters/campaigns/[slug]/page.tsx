import type { Metadata } from "next";
import { found } from "@/lib/found";
import { campaignVersions, getCampaignSummary } from "@/lib/campaigns/campaigns.server";
import { secondSendOf } from "@/lib/campaigns/second-send.server";
import { listLetters } from "@/lib/letters/records.server";
import { unpublishedDraft } from "@/lib/campaigns/campaign-letters.server";
import { discardCampaignLetter, watchCampaignNow } from "../../../../_components/campaigns/actions";
import { watchersOf } from "@/lib/email/watchers.server";
import { listAsks } from "@/lib/asks/records.server";
import { answerLabels } from "@/lib/mailings/fields";
import { requireStaff } from "@/lib/accounts/auth.server";
import { lettersSearch, type LettersSearch } from "@/lib/letters/list-search";
import { type GivenParams } from "@/lib/list-params";
import CampaignView from "../../../../_components/campaigns/CampaignView";
import Page from "../../../../_components/ui/Page";

type Params = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<GivenParams<keyof LettersSearch>>;
};

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff("supporters/campaigns");
  return { title: found(await getCampaignSummary((await params).slug)).title };
}

/**
 * A campaign: its counts, each version of its letter, with a way to edit it
 * for a campaign in the code, and its letters, searched and filtered.
 */
export default async function CampaignPage({ params, searchParams }: Params) {
  const { email, organisation } = await requireStaff("supporters/campaigns");
  const { slug } = await params;
  const campaign = found(await getCampaignSummary(slug));
  const { filter, ...search } = lettersSearch({ ...(await searchParams), campaign: slug });
  const [letters, { versions, changed }, asks, draft, watchers, secondSend] = await Promise.all([
    listLetters(filter),
    campaignVersions(slug),
    listAsks(),
    unpublishedDraft(slug),
    watchersOf({ campaign: slug }),
    secondSendOf(slug),
  ]);
  return (
    <Page kind="record" under="supporters/campaigns" here={campaign.title}>
      <CampaignView
        organisation={organisation}
        watch={{ watchers, you: email, name: "slug", value: slug, action: watchCampaignNow }}
        campaign={campaign}
        versions={versions}
        changed={changed}
        conditions={answerLabels(asks)}
        draft={draft}
        discard={discardCampaignLetter.bind(null, slug)}
        letters={letters}
        search={search}
        secondSend={secondSend}
      />
    </Page>
  );
}
