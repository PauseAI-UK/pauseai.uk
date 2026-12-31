import type { Metadata } from "next";
import { found } from "@/lib/found";
import { mailingPageData } from "@/lib/mailings/pages.server";
import { mailingCrumb, mailingTitle } from "@/lib/mailings/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { rowId } from "@/lib/list-params";
import { type ParamValue } from "@/lib/list-params";
import MailingFor from "../../../../_components/mailings/MailingFor";
import Page from "../../../../_components/ui/Page";
import {
  attachToMailing,
  detachFromMailing,
  copyMailingNow,
  rescheduleMailingNow,
  saveMailing,
  scheduleMailingNow,
  sendMailingTest,
  stopMailingNow,
  watchMailingNow,
} from "../../../../_components/mailings/actions";
import { deleteMailingDraft, leaveOutOfMailing } from "../../../../_components/mailings/pick-actions";
import { type Watch } from "../../../../_components/notifications/Watching";
import { trailWatching } from "../../../../_components/notifications/trail-watching";
import { watchersOf } from "@/lib/notifications/watchers.server";
import { watchPlace } from "@/lib/notifications/watchers";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: ParamValue; tab?: ParamValue }>;
};

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff("politicians/mailings");
  return { title: found(await mailingTitle(found(rowId((await params).id)))) };
}

/** A mailing: one imported, with a page of its recipients; a draft, to write; or one scheduled or sent. */
export default async function MailingPage({ params, searchParams }: Params) {
  const { email, organisation } = await requireStaff("politicians/mailings");
  const id = found(rowId((await params).id));
  const [data, here, watchers] = await Promise.all([
    mailingPageData(id, await searchParams, email),
    mailingCrumb(id),
    watchersOf({ mailing: id }),
  ]);
  const watch: Watch = { watchers, you: email, name: "id", value: id, action: watchMailingNow };
  const place = watchPlace(found(data).kind === "draft", watch);
  return (
    <Page kind="record" under="politicians/mailings" here={found(here)} corner={trailWatching(place.trail)}>
      <MailingFor
        organisation={organisation}
        data={found(data)}
        watch={place.band}
        actions={{
          save: saveMailing,
          attach: attachToMailing,
          detach: detachFromMailing,
          sendTest: sendMailingTest,
          schedule: scheduleMailingNow,
          deleteDraft: deleteMailingDraft,
          leaveOut: leaveOutOfMailing,
          stop: stopMailingNow,
          reschedule: rescheduleMailingNow,
          copy: copyMailingNow,
        }}
      />
    </Page>
  );
}
