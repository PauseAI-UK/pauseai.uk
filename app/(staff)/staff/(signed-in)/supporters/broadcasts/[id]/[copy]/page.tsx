import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { found } from "@/lib/found";
import { messageCopy } from "@/lib/broadcasts/pages.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { staffFirstName } from "@/lib/email/staff-address.server";
import { rowId } from "@/lib/list-params";
import MessageCopyView from "../../../../../_components/broadcasts/MessageCopyView";
import Page from "../../../../../_components/ui/Page";
import { answerReplyNow, dealWithReplyNow, reactToReplyNow } from "../../../../../_components/broadcasts/actions";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

type Params = { params: Promise<{ id: string; copy: string }> };

/** The copy in the URL, or a 404. */
async function copyOf(params: Params["params"]) {
  const { id, copy } = await params;
  return found(await messageCopy(found(rowId(id)), found(rowId(copy))));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("supporters/broadcasts");
  return { title: (await copyOf(params)).title };
}

/** Thread: one supporter's message of a broadcast. */
export default async function MessageCopyPage({ params }: Params) {
  const { email, organisation } = await requireStaff("supporters/broadcasts");
  const [one, signer] = await Promise.all([copyOf(params), staffFirstName(email)]);
  return (
    <Page
      kind="item"
      under="supporters/broadcasts"
      via={[{ href: staffHref.broadcast(one.messageId), label: one.title }]}
      here={broadcastsCopy.broadcastPages.copyCrumb(one.channel)}
    >
      <MessageCopyView
        organisation={organisation}
        one={one}
        actions={{ deal: dealWithReplyNow, answer: answerReplyNow, react: reactToReplyNow }}
        signer={signer}
      />
    </Page>
  );
}
