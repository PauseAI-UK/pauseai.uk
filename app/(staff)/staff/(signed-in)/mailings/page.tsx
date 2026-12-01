import type { Metadata } from "next";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { mailingsPage } from "@/lib/mailings/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { waitingOf } from "@/lib/email/notify.server";
import { newMailing } from "../../_components/mailings/actions";
import MailingsOverview from "../../_components/mailings/MailingsOverview";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { Refusal, ResultForm } from "../../_components/ui/ResultForm";
import { mailingsCopy } from "../../_components/mailings/copy";
import { politiciansCopy } from "../../_components/politicians/copy";

export const metadata: Metadata = { title: mailingsCopy.mailings.title };

/** The mailings, each with replies waiting marked, and the button for a new one. */
export default async function MailingsPage() {
  const { email } = await requireStaff();
  const [overview, waiting] = await Promise.all([mailingsPage(), waitingOf("mailing-replies", email)]);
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
      <MailingsOverview {...overview} waiting={waiting} />
    </Page>
  );
}
