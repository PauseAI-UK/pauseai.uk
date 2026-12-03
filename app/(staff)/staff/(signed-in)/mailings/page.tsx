import type { Metadata } from "next";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { mailingsPage } from "@/lib/mailings/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { stripsOf } from "@/lib/email/notify.server";
import { mailingReplies } from "@/lib/mailings/reply-notifications.server";
import { newMailing } from "../../_components/mailings/pick-actions";
import { dismissNotificationNow } from "../../_components/oversight/actions";
import { watchMailingNow } from "../../_components/mailings/actions";
import NotificationStrips from "../../_components/email/NotificationStrips";
import MailingsOverview from "../../_components/mailings/MailingsOverview";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { Refusal, ResultForm } from "../../_components/ui/ResultForm";
import { mailingsCopy } from "../../_components/mailings/copy";
import { politiciansCopy } from "../../_components/politicians/copy";

export const metadata: Metadata = { title: mailingsCopy.mailings.title };

/** What waits on the mailings for someone, a strip for each with replies to check; then the mailings, and the button for a new one. */
export default async function MailingsPage() {
  const { email } = await requireStaff();
  const [overview, strips] = await Promise.all([mailingsPage(), stripsOf([mailingReplies], email)]);
  return (
    <Page kind="month-list">
      <PageHead
        intro={mailingsCopy.mailings.intro}
        action={
          // A new mailing is a draft from the start, with no one ticked, and the list then chooses who it's for.
          <ResultForm action={newMailing} says={{}}>
            <SubmitButton variant="primary" fit>
              {politiciansCopy.choosing.newTitle}
            </SubmitButton>
            <Refusal />
          </ResultForm>
        }
      >
        {mailingsCopy.mailings.title}
      </PageHead>
      <NotificationStrips strips={strips} dismiss={dismissNotificationNow} watch={{ mailing: watchMailingNow }} />
      <MailingsOverview {...overview} />
    </Page>
  );
}
