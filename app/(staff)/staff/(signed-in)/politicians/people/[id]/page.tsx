import type { Metadata } from "next";
import { found } from "@/lib/found";
import { listAsks } from "@/lib/asks/records.server";
import { blockOn } from "@/lib/email/email.server";
import { pauseaiLetters, politicianLetters } from "@/lib/letters/records.server";
import { notesOn } from "@/lib/notes/records.server";
import { getPolitician, politicianHistory } from "@/lib/politicians/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { now } from "@/lib/now";
import { rowId } from "@/lib/list-params";
import { politicianAliases } from "@/lib/politicians/aliases.server";
import { addNoteNow, deleteNoteNow, editNoteNow } from "../../../../_components/notes/actions";
import { unblockAddress } from "../../../../_components/oversight/actions";
import {
  addAliasNow,
  editPoliticianNow,
  removeAliasNow,
  setMarkNow,
} from "../../../../_components/politicians/actions";
import { politicianOneOffs } from "@/lib/letters/one-off-emails.server";
import { politicianMessages } from "@/lib/politicians/correspondence.server";
import PoliticianDetails from "../../../../_components/politicians/PoliticianDetails";
import { setAnswerAndCount } from "../../../../_components/campaigns/actions";
import Page from "../../../../_components/ui/Page";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("politicians/people");
  const politician = found(await getPolitician(found(rowId((await params).id))));
  return { title: politician.name };
}

export default async function PoliticianPage({
  params,
  searchParams,
}: Params & { searchParams: Promise<{ correspondence?: string | string[]; aliases?: string | string[] }> }) {
  const staff = await requireStaff("politicians/people");
  const { organisation } = staff;
  const politician = found(await getPolitician(found(rowId((await params).id))));
  const query = await searchParams;
  const [asks, block, letters, fromPauseai, history, notes, oneOffs, messages, aliases] = await Promise.all([
    listAsks(),
    blockOn(politician.email),
    politicianLetters(politician.id),
    pauseaiLetters(politician.id),
    politicianHistory(politician.id, politician.email),
    notesOn({ politicianId: politician.id }),
    politicianOneOffs(politician.id),
    politicianMessages(politician.id),
    politicianAliases(politician),
  ]);
  return (
    <Page kind="record" under="politicians/people" here={politician.name}>
      <PoliticianDetails
        organisation={organisation}
        politician={politician}
        asks={asks}
        setStatus={setAnswerAndCount}
        block={block}
        unblock={unblockAddress}
        letters={letters}
        pauseaiLetters={fromPauseai}
        oneOffs={oneOffs}
        messages={messages}
        onlyReplies={query.correspondence === "replies"}
        aliases={aliases}
        aliasesOpen={query.aliases === "open"}
        aliasActions={{ add: addAliasNow, remove: removeAliasNow }}
        history={history}
        setMark={setMarkNow}
        editDetails={editPoliticianNow}
        notes={{
          notes,
          reader: staff,
          at: now().toISOString(),
          add: addNoteNow,
          edit: editNoteNow,
          remove: deleteNoteNow,
          organisation: staff.organisation,
        }}
      />
    </Page>
  );
}
