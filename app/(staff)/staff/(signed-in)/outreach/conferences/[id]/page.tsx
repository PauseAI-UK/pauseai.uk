import type { Metadata } from "next";
import { config } from "@/lib/server/config.server";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { eventAudience } from "@/lib/broadcasts/event-audience.server";
import { conferencePage } from "@/lib/conferences/records.server";
import { signupCounts, signupsToShow, type SignupsSearch } from "@/lib/conferences/signups.server";
import { conferenceWaiting, placesWaiting } from "@/lib/conferences/waiting.server";
import { stripsOnRecord } from "@/lib/email/notify.server";
import { watchersOf } from "@/lib/email/watchers.server";
import { found } from "@/lib/found";
import { staffConferenceId } from "@/lib/conferences/staff-address.server";
import { now } from "@/lib/now";
import { newBroadcast } from "../../../../_components/broadcasts/start-actions";
import { BroadcastSupporters } from "../../../../_components/broadcasts/BroadcastSupporters";
import { watchConferenceNow } from "../../../../_components/conferences/actions";
import ConferenceView, { ConferenceBand } from "../../../../_components/conferences/ConferenceView";
import { conferenceHref } from "../../../../_components/conferences/ConferencesList";
import PageStrips from "../../../../_components/oversight/PageStrips";
import Page from "../../../../_components/ui/Page";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<SignupsSearch> };

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff("outreach/conferences");
  return { title: found(await conferencePage(await staffConferenceId((await params).id, conferenceHref))).name };
}

/**
 * A conference: its band, with how its sign-ups stand and how many wait for
 * a place, Watch and the way to its form; under it its notifications'
 * strips, such as people waiting; then its events, or for staff who see
 * supporters its sign-ups, a page of them at a time, sorted as its URL says,
 * with the button to email everyone going to any of its events.
 */
export default async function ConferencePage({ params, searchParams }: Params) {
  const staff = await requireStaff("outreach/conferences");
  const conference = found(await conferencePage(await staffConferenceId((await params).id, conferenceHref)));
  const [audience, watchers, signups, waiting, counts] = await Promise.all([
    eventAudience(conference.events.map((event) => event.id)),
    watchersOf({ conference: conference.id }),
    signupsToShow(conference.id, canSeeSupporters(staff), await searchParams),
    placesWaiting(conference.id),
    signupCounts(conference.id),
  ]);
  return (
    <Page
      kind="record"
      under="outreach/conferences"
      here={conference.name}
      head={
        <ConferenceBand
          conference={conference}
          people={canSeeSupporters(staff)}
          placesWaiting={waiting}
          counts={counts}
          watch={{ watchers, you: staff.email, name: "id", value: conference.id, action: watchConferenceNow }}
        />
      }
      strips={
        <PageStrips
          shown={stripsOnRecord({ conference: conference.id }, [conferenceWaiting])}
          watch={{ conference: watchConferenceNow }}
        />
      }
    >
      <ConferenceView
        conference={conference}
        now={now()}
        signups={signups}
        fixtures={config.fixtures}
        broadcast={
          <BroadcastSupporters search={audience.search} total={audience.total} action={newBroadcast} going="email" />
        }
      />
    </Page>
  );
}
