import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { waitingByPart } from "@/lib/email/notify.server";
import { waitingRoomCopy } from "@/lib/broadcasts/waiting-room-copy";
import { waitingStateOf } from "@/lib/broadcasts/waiting-room";
import { communityLink, waitingRoom, waitingTabOf } from "@/lib/broadcasts/waiting-room.server";
import { rowId } from "@/lib/list-params";
import {
  answerWaitingNow,
  dismissNow,
  letInNow,
  nothingToDoNow,
  setLinkNow,
} from "../../../_components/broadcasts/waiting-room-actions";
import WaitingRoom, { CommunityLinkButton } from "../../../_components/broadcasts/WaitingRoom";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { shellCopy } from "../../../_components/shell/copy";

export const metadata: Metadata = { title: shellCopy.nav.parts["supporters/waiting-room"] };

/**
 * The WhatsApp waiting room: its link, and who's in it, a tab for each state
 * (`show`), held by default. A link to one person (`person`, as the audit
 * log's are) opens on their tab, their row open; one gone, on the tab asked for.
 */
export default async function WaitingRoomPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string; person?: string }>;
}) {
  const { email, organisation } = await requireStaff("supporters/waiting-room");
  const { show, person } = await searchParams;
  const shown = rowId(person ?? "");
  const state = (shown !== undefined && (await waitingTabOf(shown))) || waitingStateOf(show);
  const [{ people, counts }, link, waiting] = await Promise.all([
    waitingRoom(state, shown),
    communityLink(),
    waitingByPart(email),
  ]);
  return (
    <Page kind="list">
      <PageHead
        intro={waitingRoomCopy.page.intro}
        action={<CommunityLinkButton organisation={organisation} link={link} setLink={setLinkNow} />}
      >
        {shellCopy.nav.parts["supporters/waiting-room"]}
      </PageHead>
      <WaitingRoom
        organisation={organisation}
        viewer={email}
        opened={shown}
        state={state}
        people={people}
        counts={counts}
        waiting={waiting["supporters/waiting-room"]}
        actions={{
          letIn: letInNow,
          dismiss: dismissNow,
          setLink: setLinkNow,
          answer: answerWaitingNow,
          nothing: nothingToDoNow,
        }}
      />
    </Page>
  );
}
