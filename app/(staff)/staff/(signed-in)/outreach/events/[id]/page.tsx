import type { Metadata } from "next";
import { found } from "@/lib/found";
import { now } from "@/lib/now";
import { requireStaff } from "@/lib/accounts/auth.server";
import { eventAudience } from "@/lib/broadcasts/event-audience.server";
import { eventPage } from "@/lib/events/event-page.server";
import { staffEmails } from "@/lib/events/staff-events-list.server";
import { newBroadcast } from "../../../../_components/broadcasts/start-actions";
import { BroadcastSupporters } from "../../../../_components/broadcasts/BroadcastSupporters";
import { saveEventNow } from "../../../../_components/events/actions";
import { EventEdit, EventsEditing } from "../../../../_components/events/EventEdit";
import EventRecord from "../../../../_components/events/EventRecord";
import Page from "../../../../_components/ui/Page";
import { cornerActionClass } from "../../../../_components/ui/CornerActions";

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireStaff("outreach/events");
  const { event } = found(await eventPage((await params).id));
  return { title: event.name };
}

/**
 * One of our events: what the events list says of it, with the Edit the
 * list has for its owner and doc, its guests on Luma and the button to
 * email those going.
 */
export default async function EventPage({ params }: Params) {
  const { organisation } = await requireStaff("outreach/events");
  const { id } = await params;
  const event = found(await eventPage(id));
  const audience = await eventAudience([event.event.id]);
  return (
    <Page kind="record" under="outreach/events" here={event.event.name}>
      <EventsEditing>
        <EventRecord
          organisation={organisation}
          {...event}
          now={now()}
          edit={
            <EventEdit
              event={event.event}
              staff={await staffEmails()}
              save={saveEventNow}
              trigger={cornerActionClass}
            />
          }
          broadcast={
            <BroadcastSupporters search={audience.search} total={audience.total} action={newBroadcast} going="email" />
          }
        />
      </EventsEditing>
    </Page>
  );
}
