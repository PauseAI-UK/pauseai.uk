import type { Metadata } from "next";
import { requireStaff } from "@/lib/accounts/auth.server";
import { conferenceToEdit, eventsToChoose } from "@/lib/conferences/records.server";
import { found } from "@/lib/found";
import { rowId } from "@/lib/list-params";
import { saveConference } from "../../../../../_components/conferences/actions";
import ConferenceForm from "../../../../../_components/conferences/ConferenceForm";
import { conferenceHref } from "../../../../../_components/conferences/ConferencesList";
import Page from "../../../../../_components/ui/Page";
import PageHead from "../../../../../_components/ui/PageHead";
import { conferencesCopy } from "../../../../../_components/conferences/copy";

const copy = conferencesCopy.conferenceForm;

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("outreach/conferences");
  return { title: copy.editTitle(found(await conferenceToEdit(found(rowId((await params).id)))).name) };
}

/** A conference, to change its name, events and nights. */
export default async function EditConferencePage({ params }: Params) {
  await requireStaff("outreach/conferences");
  const conference = found(await conferenceToEdit(found(rowId((await params).id))));
  return (
    <Page
      kind="form"
      under="outreach/conferences"
      via={[{ href: conferenceHref(conference.id), label: conference.name }]}
      here={conferencesCopy.conference.edit}
    >
      <PageHead>{copy.editTitle(conference.name)}</PageHead>
      <ConferenceForm conference={conference} events={await eventsToChoose(conference.events)} save={saveConference} />
    </Page>
  );
}
