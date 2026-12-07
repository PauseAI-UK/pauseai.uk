import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { eventsToChoose } from "@/lib/conferences/records.server";
import { newConference } from "../../../../_components/conferences/actions";
import ConferenceForm from "../../../../_components/conferences/ConferenceForm";
import Page from "../../../../_components/ui/Page";
import PageHead from "../../../../_components/ui/PageHead";
import { conferencesCopy } from "../../../../_components/conferences/copy";

const copy = conferencesCopy.conferenceForm;

export const metadata: Metadata = { title: copy.newTitle };

/** New conference: its name, slug, events and nights, then its page. */
export default async function NewConferencePage() {
  await requireStaff("outreach/conferences");
  return (
    <Page kind="form" under="outreach/conferences" here={copy.newTitle}>
      <PageHead>{copy.newTitle}</PageHead>
      <ConferenceForm conference={null} events={await eventsToChoose()} save={newConference} />
    </Page>
  );
}
