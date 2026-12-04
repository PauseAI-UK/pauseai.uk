import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { requireStaff } from "@/lib/accounts/auth.server";
import { listConferences } from "@/lib/conferences/records.server";
import { conferenceWaiting } from "@/lib/conferences/waiting.server";
import { stripsOf } from "@/lib/email/notify.server";
import { now } from "@/lib/now";
import { watchConferenceNow } from "../../_components/conferences/actions";
import ConferencesList from "../../_components/conferences/ConferencesList";
import NotificationStrips from "../../_components/email/NotificationStrips";
import { dismissNotificationNow } from "../../_components/oversight/actions";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { conferencesCopy } from "../../_components/conferences/copy";

const copy = conferencesCopy.conferences;

export const metadata: Metadata = { title: copy.title };

/**
 * What waits at the conferences for someone, a strip each, such as people
 * waiting for a place; then every conference, a row each under the month it
 * starts in, leading to its page. New conference makes one.
 */
export default async function ConferencesPage() {
  const { email } = await requireStaff();
  const [conferences, strips] = await Promise.all([listConferences(), stripsOf([conferenceWaiting], email)]);
  return (
    <Page kind="month-list">
      <PageHead
        intro={copy.intro}
        action={
          <ButtonLink variant="primary" fit href="/staff/conferences/new">
            {conferencesCopy.conferenceForm.newTitle}
          </ButtonLink>
        }
      >
        {copy.title}
      </PageHead>
      <NotificationStrips strips={strips} dismiss={dismissNotificationNow} watch={{ conference: watchConferenceNow }} />
      <ConferencesList conferences={conferences} now={now().toISOString()} />
    </Page>
  );
}
