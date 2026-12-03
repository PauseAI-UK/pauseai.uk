import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import { daysSpanned, nightRanges } from "@/lib/conferences/conferences";
import type { ConferenceEvent, ConferencePage } from "@/lib/conferences/records.server";
import { ownerNeeded } from "@/lib/events/list";
import { staffTime } from "@/lib/staff-time";
import { EventName, Place } from "../events/EventsTable";
import Band, { BandFact } from "../ui/Band";
import Counts from "../ui/Counts";
import details from "../ui/Details.module.css";
import Empty from "../ui/Empty";
import Grid, { Card } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import { eventsCopy } from "../events/copy";
import { conferenceHref } from "./ConferencesList";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conference;
const words = eventsCopy.events.columns;
const counted = eventsCopy.event.counted;

/**
 * A conference's events' columns, as the events list has them: when each
 * starts, its name, leading to its page, where it is, how many are going,
 * and how many wait for a host's approval.
 */
function eventColumns(now: Date): ListColumn<ConferenceEvent>[] {
  return [
    { key: "when", label: words.when, short: true, cell: (event) => staffTime(event.startAt) },
    { key: "name", label: words.name, words: "name", cell: (event) => <EventName event={event} /> },
    {
      key: "place",
      label: words.place,
      short: true,
      cell: (event) => <Place event={event} needed={ownerNeeded(event, now)} />,
    },
    { key: "going", label: words.going, short: true, cell: (event) => event.going },
    {
      key: "pending",
      label: eventsCopy.event.statuses.pending_approval,
      short: true,
      cell: (event) => event.pending,
    },
  ];
}

/**
 * A conference's page: the band, with the days its events span, how many
 * it has and the nights it offers beds for, at its right how many people
 * are going to any of them and how many wait for approval, as an event's
 * band counts its guests, and at its top right `watch` and the way to its
 * form; then a card of its events, each as the events
 * list has it at `now`, with `broadcast` at its title's right, the button
 * to email everyone going to any of them, for staff who see supporters
 * (`people`).
 */
export default function ConferenceView({
  conference,
  now,
  people,
  watch,
  broadcast,
}: {
  conference: ConferencePage;
  now: Date;
  /** Whether the staff member sees supporters, and so the button to email them. */
  people: boolean;
  watch: ReactNode;
  broadcast: ReactNode;
}) {
  const { events, nights } = conference;
  return (
    <>
      <Band
        className={details.band}
        title={conference.name}
        corner={
          <>
            {watch}
            <StaffLink
              className={buttonClass({ variant: "ghost", size: "small", fit: true })}
              href={`${conferenceHref(conference.slug)}/edit`}
            >
              {copy.edit}
            </StaffLink>
          </>
        }
        aside={
          events.length > 0 && (
            <Counts
              counts={[
                { key: "going", n: conference.going, label: counted.approved, tone: "green" },
                { key: "pending", n: conference.pending, label: counted.pending_approval, tone: "blue" },
              ]}
            />
          )
        }
      >
        <BandFact label={copy.when}>
          {events.length > 0 && daysSpanned(events[0].startAt, events[events.length - 1].startAt)}
        </BandFact>
        <BandFact label={copy.events}>{events.length}</BandFact>
        <BandFact label={copy.nights}>{nights.length > 0 ? nightRanges(nights) : copy.noNights}</BandFact>
      </Band>
      <Grid>
        <Card
          span={6}
          title={copy.eventsTitle}
          id="conference-events"
          action={people && events.length > 0 && broadcast}
        >
          {events.length > 0 ? (
            <ListTable columns={eventColumns(now)} rows={events} rowKey={(event) => event.id} />
          ) : (
            <Empty>{copy.noEvents}</Empty>
          )}
        </Card>
      </Grid>
    </>
  );
}
