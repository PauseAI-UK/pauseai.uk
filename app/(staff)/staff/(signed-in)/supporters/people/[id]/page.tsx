import type { Metadata } from "next";
import { found } from "@/lib/found";
import { now } from "@/lib/now";
import { broadcastsToSupporter } from "@/lib/broadcasts/supporter-pages.server";
import { signupEventLinks } from "@/lib/conferences/signups";
import { signupsOf } from "@/lib/conferences/signups.server";
import { signaturesOf } from "@/lib/open-letters/records.server";
import { notesOn } from "@/lib/notes/records.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import { getSupporter } from "@/lib/supporters/records.server";
import { rowId } from "@/lib/list-params";
import { canonicalSupporter, supporterTitle } from "@/lib/supporters/supporters";
import { optOutChoices } from "@/lib/supporters/opt-out-choices";
import { config } from "@/lib/server/config.server";
import {
  addSupporterNoteNow,
  deleteSupporterNoteNow,
  editSupporterNoteNow,
} from "../../../../_components/notes/actions";
import { recordOptOutNow } from "../../../../_components/supporters/actions";
import DevPreferences from "../../../../_components/supporters/DevPreferences";
import OptOutForm from "../../../../_components/supporters/OptOutForm";
import EraseLink from "../../../../_components/erasure/EraseLink";
import Notes from "../../../../_components/notes/Notes";
import SupporterBroadcasts from "../../../../_components/broadcasts/SupporterBroadcasts";
import SupporterSignups from "../../../../_components/conferences/SupporterSignups";
import SupporterSignatures from "../../../../_components/open-letters/SupporterSignatures";
import SupporterDetails from "../../../../_components/supporters/SupporterDetails";
import { supporterOneOffs } from "@/lib/letters/one-off-emails.server";
import { OneOffTable } from "../../../../_components/letters/OneOffList";
import Page from "../../../../_components/ui/Page";
import { joiningReason } from "@/lib/broadcasts/waiting-room-reply.server";

type Params = { params: Promise<{ id: string }> };

/** The supporter with the ID in the URL; a redirect to their own page when it was merged into theirs; or a 404. */
async function supporterOf(params: Params["params"]) {
  const id = found(rowId((await params).id));
  return canonicalSupporter(id, found(await getSupporter(id)));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("supporters/people");
  const supporter = await supporterOf(params);
  return { title: supporterTitle(supporter.summary) };
}

/** One supporter: everything known of them, and what they did. */
export default async function SupporterPage({ params }: Params) {
  const staff = await requireStaff("supporters/people");
  const { organisation } = staff;
  const supporter = await supporterOf(params);
  const [notes, oneOffs, broadcasts, reason, signups, signatures] = await Promise.all([
    notesOn({ supporterId: supporter.summary.id }),
    supporterOneOffs(supporter.summary.id),
    broadcastsToSupporter(supporter.summary.id),
    joiningReason(supporter.summary.id),
    signupsOf(supporter.summary.id),
    signaturesOf(supporter.summary.id),
  ]);
  return (
    <Page kind="record" under="supporters/people" here={supporterTitle(supporter.summary)}>
      <SupporterDetails
        organisation={organisation}
        supporter={supporter}
        erase={<EraseLink supporterId={supporter.summary.id} />}
        signups={
          <>
            <SupporterSignups organisation={organisation} signups={signups} />
            <SupporterSignatures organisation={organisation} signatures={signatures} />
          </>
        }
        signupEvents={signupEventLinks(signups)}
        oneOffs={<OneOffTable organisation={organisation} threads={oneOffs} />}
        messages={<SupporterBroadcasts organisation={organisation} broadcasts={broadcasts} />}
        sentAndNoted={{ broadcasts: broadcasts.length, notes: notes.length }}
        optOut={
          <>
            <OptOutForm
              supporterId={supporter.summary.id}
              choices={optOutChoices(supporter.permissions, organisation.consent, supporter.summary.lumaContact)}
              record={recordOptOutNow}
            />
            <DevPreferences
              emails={supporter.summary.emails}
              permissions={supporter.permissions}
              consent={organisation.consent}
              fixtures={config.fixtures}
            />
          </>
        }
        notes={
          <Notes
            organisation={organisation}
            notes={notes}
            supporterId={supporter.summary.id}
            reason={reason}
            reader={staff}
            at={now().toISOString()}
            add={addSupporterNoteNow}
            edit={editSupporterNoteNow}
            remove={deleteSupporterNoteNow}
          />
        }
      />
    </Page>
  );
}
