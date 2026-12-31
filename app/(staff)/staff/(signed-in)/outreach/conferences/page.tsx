import { staffHref } from "@/lib/staff-links";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { requireStaff } from "@/lib/accounts/auth.server";
import { listConferences } from "@/lib/conferences/records.server";
import { conferenceWaiting } from "@/lib/conferences/waiting.server";
import { stripsOnPage } from "@/lib/notifications/records.server";
import { now } from "@/lib/now";
import { watchConferenceNow } from "../../../_components/conferences/actions";
import ConferencesList from "../../../_components/conferences/ConferencesList";
import PageStrips from "../../../_components/oversight/PageStrips";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import { conferencesCopy } from "../../../_components/conferences/copy";

const copy = conferencesCopy.conferences;

export const metadata: Metadata = { title: copy.title };

/**
 * Every conference, a row each under the month it starts in, leading to its
 * page, under what waits at them for someone, such as people waiting for a
 * place. New conference makes one.
 */
export default async function ConferencesPage() {
  const { organisation } = await requireStaff("outreach/conferences");
  const conferences = await listConferences();
  return (
    <Page
      kind="month-list"
      head={
        <PageHead
          intro={copy.intro}
          action={
            <ButtonLink variant="primary" fit href={staffHref.newConference}>
              {conferencesCopy.conferenceForm.newTitle}
            </ButtonLink>
          }
        >
          {copy.title}
        </PageHead>
      }
      strips={
        <PageStrips
          shown={stripsOnPage("outreach/conferences", [conferenceWaiting])}
          watch={{ conference: watchConferenceNow }}
        />
      }
    >
      <ConferencesList organisation={organisation} conferences={conferences} now={now().toISOString()} />
    </Page>
  );
}
