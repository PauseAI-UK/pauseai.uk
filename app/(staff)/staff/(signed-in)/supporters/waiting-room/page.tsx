import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { waitingByPart } from "@/lib/notifications/records.server";
import { waitingRoomCopy } from "@/lib/broadcasts/waiting-room-copy";
import { communityLink, waitingRoomAt } from "@/lib/broadcasts/waiting-room.server";
import {
  answerWaitingNow,
  dismissNow,
  letInNow,
  messagedNow,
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
  const [{ state, opened, people, counts }, link, waiting] = await Promise.all([
    waitingRoomAt(show, person),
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
        opened={opened}
        state={state}
        people={people}
        link={link}
        counts={counts}
        waiting={waiting["supporters/waiting-room"]}
        actions={{
          letIn: letInNow,
          messaged: messagedNow,
          dismiss: dismissNow,
          setLink: setLinkNow,
          answer: answerWaitingNow,
          nothing: nothingToDoNow,
        }}
      />
    </Page>
  );
}
