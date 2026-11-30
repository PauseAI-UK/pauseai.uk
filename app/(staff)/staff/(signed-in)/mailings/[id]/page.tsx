import type { Metadata } from "next";
import { found } from "@/lib/found";
import { mailingPageData } from "@/lib/mailings/pages.server";
import { mailingCrumb, mailingTitle } from "@/lib/mailings/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { rowId } from "@/lib/list-params";
import { type ParamValue } from "@/lib/list-params";
import MailingFor from "../../../_components/mailings/MailingFor";
import Page from "../../../_components/ui/Page";
import {
  attachToMailing,
  deleteMailingDraft,
  leaveOutOfMailing,
  detachFromMailing,
  copyMailingNow,
  rescheduleMailingNow,
  saveMailing,
  scheduleMailingNow,
  sendMailingTest,
  stopMailingNow,
  watchMailingNow,
} from "../../../_components/mailings/actions";
import Watching from "../../../_components/email/Watching";
import { watchersOf } from "@/lib/email/watchers.server";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: ParamValue; tab?: ParamValue }>;
};

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff();
  return { title: found(await mailingTitle(found(rowId((await params).id)))) };
}

/** A mailing: one imported, with a page of its recipients; a draft, to write; or one scheduled or sent. */
export default async function MailingPage({ params, searchParams }: Params) {
  const { email } = await requireStaff();
  const id = found(rowId((await params).id));
  const [data, here, watchers] = await Promise.all([
    mailingPageData(id, await searchParams, email),
    mailingCrumb(id),
    watchersOf({ mailing: id }),
  ]);
  const watch = <Watching watchers={watchers} you={email} name="id" value={id} action={watchMailingNow} />;
  // A draft has no band, so Watch is at the right of the trail above its title.
  const draft = found(data).kind === "draft";
  return (
    <Page kind="record" under="mailings" here={found(here)} corner={draft && watch}>
      <MailingFor
        data={found(data)}
        watch={!draft && watch}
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
