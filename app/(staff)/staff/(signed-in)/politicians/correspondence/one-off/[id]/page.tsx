import type { Metadata } from "next";
import { found } from "@/lib/found";
import { getOneOffThread } from "@/lib/letters/one-off-emails.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { rowId } from "@/lib/list-params";
import OneOffThreadView from "../../../../../_components/letters/OneOffThreadView";
import Page from "../../../../../_components/ui/Page";
import { lettersCopy } from "../../../../../_components/letters/copy";

type Params = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: lettersCopy.oneOff.title };

/** One thread with a politician: every message, oldest first. */
export default async function OneOffThreadPage({ params }: Params) {
  const { organisation } = await requireStaff("politicians/correspondence");
  const thread = found(await getOneOffThread(found(rowId((await params).id))));
  return (
    <Page kind="item" under="politicians/correspondence" here={lettersCopy.oneOff.crumb}>
      <OneOffThreadView organisation={organisation} thread={thread} />
    </Page>
  );
}
