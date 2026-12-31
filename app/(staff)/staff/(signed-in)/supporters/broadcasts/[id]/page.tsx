import type { Metadata } from "next";
import { found } from "@/lib/found";
import { broadcastCrumb, broadcastPageData, broadcastTitle } from "@/lib/broadcasts/pages.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { rowId } from "@/lib/list-params";
import { type ParamValue } from "@/lib/list-params";
import BroadcastFor from "../../../../_components/broadcasts/BroadcastFor";
import Page from "../../../../_components/ui/Page";
import { broadcastWriterActions } from "../../../../_components/broadcasts/writer-actions";
import { watchBroadcastNow } from "../../../../_components/broadcasts/actions";
import { type Watch } from "../../../../_components/notifications/Watching";
import { trailWatching } from "../../../../_components/notifications/trail-watching";
import { watchersOf } from "@/lib/notifications/watchers.server";
import { watchPlace } from "@/lib/notifications/watchers";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: ParamValue; tab?: ParamValue; sort?: ParamValue; dir?: ParamValue }>;
};

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff("supporters/broadcasts");
  return { title: found(await broadcastTitle(found(rowId((await params).id)))) };
}

/** A broadcast to supporters: a draft, to write; or one scheduled or sent. */
export default async function BroadcastPage({ params, searchParams }: Params) {
  const { email, organisation } = await requireStaff("supporters/broadcasts");
  const id = found(rowId((await params).id));
  const [data, here, watchers] = await Promise.all([
    broadcastPageData(id, await searchParams, email),
    broadcastCrumb(id),
    watchersOf({ mailing: id }),
  ]);
  const watch: Watch = { watchers, you: email, name: "id", value: id, action: watchBroadcastNow };
  const place = watchPlace(found(data).kind === "draft", watch);
  return (
    <Page kind="record" under="supporters/broadcasts" here={found(here)} corner={trailWatching(place.trail)}>
      <BroadcastFor
        organisation={organisation}
        data={found(data)}
        actions={broadcastWriterActions}
        watch={place.band}
      />
    </Page>
  );
}
