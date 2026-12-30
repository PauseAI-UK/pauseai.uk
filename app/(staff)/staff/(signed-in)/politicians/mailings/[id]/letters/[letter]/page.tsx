import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { found } from "@/lib/found";
import { letterThread } from "@/lib/mailings/letter-thread.server";
import { listAsks } from "@/lib/asks/records.server";
import { getPauseaiLetter } from "@/lib/letters/records.server";
import { getPolitician } from "@/lib/politicians/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { replyWaiting } from "@/lib/mailings/replies.server";
import { rowId } from "@/lib/list-params";
import FindInGmail from "../../../../../../_components/letters/FindInGmail";
import { letterTitle } from "../../../../../../_components/letters/LetterHistory";
import LetterView from "../../../../../../_components/letters/LetterView";
import MailingReplyThread from "../../../../../../_components/mailings/MailingReplyThread";
import { answerLetterReplyNow, nothingToDoNow } from "../../../../../../_components/mailings/actions";
import { setAnswerAndCount } from "../../../../../../_components/campaigns/actions";
import Page from "../../../../../../_components/ui/Page";
import AskRow, { AskRows } from "../../../../../../_components/politicians/AskRow";
import { lettersCopy } from "../../../../../../_components/letters/copy";

type Params = { params: Promise<{ id: string; letter: string }> };

/** The IDs in the URL, its mailing's and its letter's; or a 404. */
async function idsOf(params: Params["params"]): Promise<[number, number]> {
  const { id, letter } = await params;
  return [found(rowId(id)), found(rowId(letter))];
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("politicians/mailings");
  return { title: letterTitle(found(await getPauseaiLetter(...(await idsOf(params))))) };
}

/**
 * One of a mailing's letters: how it stands, the letter as it went and
 * every reply in its thread, with Find it in Gmail, and what to do with a
 * reply waiting for staff, beside the mailing's ask, to set the
 * politician's answer, and its history.
 */
export default async function MailingLetterPage({ params }: Params) {
  const { email, organisation } = await requireStaff("politicians/mailings");
  const ids = await idsOf(params);
  const [pauseaiLetter, thread, asks, reply] = await Promise.all([
    getPauseaiLetter(...ids),
    letterThread(...ids),
    listAsks(),
    replyWaiting(ids[1], email),
  ]);
  const letter = found(pauseaiLetter);
  const politician = found(await getPolitician(letter.politicianId));
  return (
    <Page
      kind="item"
      under="politicians/mailings"
      via={[{ href: staffHref.mailing(letter.mailingId), label: letter.mailing }]}
      here={lettersCopy.letters.crumb}
    >
      <LetterView
        organisation={organisation}
        letter={letter}
        politician={politician}
        asks={asks}
        answer={(ask) => (
          <AskRows>
            <AskRow politician={politician} ask={ask} setStatus={setAnswerAndCount} />
          </AskRows>
        )}
      >
        <MailingReplyThread
          thread={found(thread)}
          link={<FindInGmail find={letter.gmail} />}
          {...reply}
          asked={{
            politician,
            ask: asks.find((one) => one.slug === letter.mailingAsk),
            setStatus: setAnswerAndCount,
          }}
          deal={nothingToDoNow}
          answer={answerLetterReplyNow}
        />
      </LetterView>
    </Page>
  );
}
