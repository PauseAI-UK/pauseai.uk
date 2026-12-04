import type { Metadata } from "next";
import { canSeeSupporters, requireStaff } from "@/lib/accounts/auth.server";
import { eventAudience } from "@/lib/broadcasts/event-audience.server";
import { conferencePage } from "@/lib/conferences/records.server";
import { signupCounts, signupsToShow, type SignupsSearch } from "@/lib/conferences/signups.server";
import { conferenceWaiting, placesWaiting } from "@/lib/conferences/waiting.server";
import { stripsOf } from "@/lib/email/notify.server";
import { watchersOf } from "@/lib/email/watchers.server";
import { found } from "@/lib/found";
import { now } from "@/lib/now";
import { newBroadcast } from "../../../_components/broadcasts/start-actions";
import { BroadcastSupporters } from "../../../_components/broadcasts/BroadcastSupporters";
import { watchConferenceNow } from "../../../_components/conferences/actions";
import ConferenceView from "../../../_components/conferences/ConferenceView";
import NotificationStrips from "../../../_components/email/NotificationStrips";
import { dismissNotificationNow } from "../../../_components/oversight/actions";
import Page from "../../../_components/ui/Page";

type Params = { params: Promise<{ slug: string }>; searchParams: Promise<SignupsSearch> };

export async function generateMetadata({ params }: Pick<Params, "params">): Promise<Metadata> {
  await requireStaff();
  return { title: found(await conferencePage((await params).slug)).name };
}

/**
 * A conference: how its sign-ups stand, its nights and its events, each with how many are going,
 * with Watch, the way to its form, and for staff who see supporters the
 * button to email everyone going to any of its events, how many wait for
 * a place, its notifications' strips, such as people waiting, and its sign-ups, a page of
 * them at a time, sorted as its URL says.
 */
export default async function ConferencePage({ params, searchParams }: Params) {
  const staff = await requireStaff();
  const conference = found(await conferencePage((await params).slug));
  const [audience, watchers, signups, waiting, strips, counts] = await Promise.all([
    eventAudience(conference.events.map((event) => event.id)),
    watchersOf({ conference: conference.id }),
    signupsToShow(conference.id, canSeeSupporters(staff), await searchParams),
    placesWaiting(conference.id),
    stripsOf([conferenceWaiting], staff.email, { conference: conference.id }),
    signupCounts(conference.id),
  ]);
  return (
    <Page kind="record" under="conferences" here={conference.name}>
      <ConferenceView
        conference={conference}
        now={now()}
        people={canSeeSupporters(staff)}
        signups={signups}
        placesWaiting={waiting}
        strips={
          <NotificationStrips
            strips={strips}
            dismiss={dismissNotificationNow}
            watch={{ conference: watchConferenceNow }}
          />
        }
        counts={counts}
        watch={{ watchers, you: staff.email, name: "id", value: conference.id, action: watchConferenceNow }}
        broadcast={
          <BroadcastSupporters search={audience.search} total={audience.total} action={newBroadcast} going="email" />
        }
      />
    </Page>
  );
}
