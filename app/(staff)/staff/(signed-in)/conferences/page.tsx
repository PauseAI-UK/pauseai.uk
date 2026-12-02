import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { requireStaff } from "@/lib/accounts/auth.server";
import { listConferences } from "@/lib/conferences/records.server";
import ConferencesList from "../../_components/conferences/ConferencesList";
import Page from "../../_components/ui/Page";
import PageHead from "../../_components/ui/PageHead";
import { conferencesCopy } from "../../_components/conferences/copy";

const copy = conferencesCopy.conferences;

export const metadata: Metadata = { title: copy.title };

/** Every conference, each leading to its page. New conference makes one. */
export default async function ConferencesPage() {
  await requireStaff();
  return (
    <Page kind="list">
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
      <ConferencesList conferences={await listConferences()} />
    </Page>
  );
}
