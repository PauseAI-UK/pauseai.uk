import type { Metadata } from "next";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { mailingsPage } from "@/lib/mailings/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { stripsOnPage } from "@/lib/notifications/records.server";
import { mailingReplies } from "@/lib/mailings/reply-notifications.server";
import { newMailing } from "../../../_components/mailings/pick-actions";
import PageStrips from "../../../_components/oversight/PageStrips";
import { watchMailingNow } from "../../../_components/mailings/actions";
import MailingsOverview from "../../../_components/mailings/MailingsOverview";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { Refusal, ResultForm } from "../../../_components/ui/ResultForm";
import { mailingsCopy } from "../../../_components/mailings/copy";
import { politiciansCopy } from "../../../_components/politicians/copy";

export const metadata: Metadata = { title: mailingsCopy.mailings.title };

/** The mailings, and the button for a new one, under what waits on them for someone. */
export default async function MailingsPage() {
  const { organisation } = await requireStaff("politicians/mailings");
  const overview = await mailingsPage();
  return (
    <Page
      kind="month-list"
      head={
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
      }
      strips={
        <PageStrips
          shown={stripsOnPage("politicians/mailings", [mailingReplies])}
          watch={{ mailing: watchMailingNow }}
        />
      }
    >
      <MailingsOverview organisation={organisation} {...overview} />
    </Page>
  );
}
