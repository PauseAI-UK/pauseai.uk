import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { found } from "@/lib/found";
import { listAsks } from "@/lib/asks/records.server";
import { getSupporterLetter } from "@/lib/letters/records.server";
import { getPolitician } from "@/lib/politicians/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { rowId } from "@/lib/list-params";
import FindInGmail from "../../../../../_components/letters/FindInGmail";
import { letterTitle } from "../../../../../_components/letters/LetterHistory";
import CampaignReplyThread from "../../../../../_components/campaigns/CampaignReplyThread";
import { nothingToDoOnCampaign, setAskStatusOnCampaign } from "../../../../../_components/campaigns/actions";
import { campaignReplyWaiting } from "@/lib/campaigns/replies.server";
import LetterView from "../../../../../_components/letters/LetterView";
import Page from "../../../../../_components/ui/Page";
import AskRow, { AskRows } from "../../../../../_components/politicians/AskRow";
import { lettersCopy } from "../../../../../_components/letters/copy";

type Params = { params: Promise<{ id: string }> };

/** The supporter's letter with the ID in the URL, or a 404. */
async function letterOf(params: Params["params"]) {
  return found(await getSupporterLetter(found(rowId((await params).id))));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("supporters/campaigns");
  return { title: letterTitle(await letterOf(params)) };
}

/**
 * A supporter's letter: how it stands, the letter as an email, with Find it
 * in Gmail for its copy in the policy inbox, and what to do with a reply
 * waiting for staff, beside its campaign's ask, to set the MP's answer, and
 * its history.
 */
export default async function LetterPage({ params }: Params) {
  const { organisation } = await requireStaff("supporters/campaigns");
  const [letter, asks] = await Promise.all([letterOf(params), listAsks()]);
  const waiting = await campaignReplyWaiting(letter.id);
  const politician = found(await getPolitician(letter.politicianId));
  return (
    <Page
      kind="item"
      under="supporters/campaigns"
      via={[{ href: staffHref.campaign(letter.campaign), label: letter.campaignTitle }]}
      here={lettersCopy.letters.crumb}
    >
      <LetterView
        organisation={organisation}
        letter={letter}
        politician={politician}
        asks={asks}
        answer={(ask) => (
          <AskRows>
            <AskRow politician={politician} ask={ask} setStatus={setAskStatusOnCampaign} />
          </AskRows>
        )}
      >
        <CampaignReplyThread
          letter={letter}
          link={<FindInGmail find={letter.gmail} />}
          waiting={waiting}
          politician={politician}
          ask={asks.find((ask) => ask.slug === letter.campaignAsk)}
          setStatus={setAskStatusOnCampaign}
          deal={nothingToDoOnCampaign}
        />
      </LetterView>
    </Page>
  );
}
