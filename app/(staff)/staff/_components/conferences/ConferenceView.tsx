import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import { daysSpanned, nightRanges } from "@/lib/conferences/conferences";
import type { ConferenceEvent, ConferencePage } from "@/lib/conferences/records.server";
import type { ConferenceSignup, SignupEventStatus } from "@/lib/conferences/signups";
import { ownerNeeded } from "@/lib/events/list";
import { staffDate, staffTime } from "@/lib/staff-time";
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
import { BedTag, signupEventColumns, SignupNights } from "./SupporterSignups";

const copy = conferencesCopy.conference;
const words = eventsCopy.events.columns;
const counted = eventsCopy.event.counted;

/**
 * A conference's events' columns, as the events list has them: when each
 * starts, its name, leading to its page, and where it is. `counts`, how
 * many are going, and how many wait for a host's approval, too: for a page
 * without the sign-ups' table, whose foot counts them.
 */
function eventColumns(now: Date, counts: boolean): ListColumn<ConferenceEvent>[] {
  return [
    { key: "when", label: words.when, short: true, cell: (event) => staffTime(event.startAt) },
    { key: "name", label: words.name, words: "name", cell: (event) => <EventName event={event} /> },
    {
      key: "place",
      label: words.place,
      short: true,
      cell: (event) => <Place event={event} needed={ownerNeeded(event, now)} />,
    },
    ...(counts
      ? ([
          { key: "going", label: words.going, short: true, cell: (event) => event.going },
          {
            key: "pending",
            label: eventsCopy.event.statuses.pending_approval,
            short: true,
            cell: (event) => event.pending,
          },
        ] satisfies ListColumn<ConferenceEvent>[])
      : []),
  ];
}

/**
 * A conference's sign-ups' columns: who, leading to their supporter's
 * page; a column for each of its events, headed by when it starts, with
 * where they stand for it (signupEventColumns); whether they asked for a bed, and
 * where that stands; the nights they chose, or that they haven't yet, once
 * the bed is approved; and when they signed up.
 */
function signupColumns(events: ConferenceEvent[]): ListColumn<ConferenceSignup>[] {
  return [
    {
      key: "name",
      label: eventsCopy.event.columns.name,
      words: "name",
      cell: (signup) => <StaffLink href={`/staff/supporters/${signup.supporter}`}>{signup.name}</StaffLink>,
    },
    ...signupEventColumns<ConferenceSignup>(events),
    {
      key: "bed",
      label: copy.signups.bed,
      short: true,
      cell: (signup) => <BedTag bed={signup.bed} />,
    },
    {
      key: "nights",
      label: copy.signups.nights,
      short: true,
      cell: (signup) => <SignupNights bed={signup.bed} nights={signup.nights} />,
    },
    { key: "at", label: copy.signups.at, short: true, cell: (signup) => staffDate(signup.at) },
  ];
}

/** Whether a sign-up is going to an event, and whether it waits for approval: by Luma's status, or the form's until then. */
const GOING: Record<SignupEventStatus["from"], string> = { luma: "approved", form: "registered" };
const AWAITING: Record<SignupEventStatus["from"], string> = { luma: "pending_approval", form: "pending" };

/**
 * The sign-ups' table's foot: for each event, how many of the sign-ups in
 * its column are going, and how many wait for approval, named at the foot
 * of the names. It adds up the tags above it.
 */
function signupTotals(events: ConferenceEvent[], signups: ConferenceSignup[]) {
  const total = (label: string, is: Record<SignupEventStatus["from"], string>) => ({
    key: label,
    cells: {
      name: label,
      ...Object.fromEntries(
        events.map((event) => [
          event.id,
          signups.filter((signup) => {
            const status = signup.events[event.id];
            return status !== undefined && status.status === is[status.from];
          }).length,
        ]),
      ),
    },
  });
  return [total(words.going, GOING), total(eventsCopy.event.statuses.pending_approval, AWAITING)];
}

/**
 * A conference's page: the band, with the days its events span, how many
 * it has and the nights it offers beds for, at its right how many people
 * are going to any of them and how many wait for approval, as an event's
 * band counts its guests, and at its top right `watch` and the way to its
 * form; then a card of its events, each as the events
 * list has it at `now`, with `broadcast` at its title's right, the button
 * to email everyone going to any of them, for staff who see supporters
 * (`people`); and for them a card of its `signups`, everyone who has sent
 * its form, newest first, with how many are going to each event at its
 * foot. Without that table, the events' card counts them instead.
 */
export default function ConferenceView({
  conference,
  now,
  people,
  signups,
  watch,
  broadcast,
}: {
  conference: ConferencePage;
  now: Date;
  /** Whether the staff member sees supporters, and so the button to email them. */
  people: boolean;
  /** Its sign-ups, for staff who see supporters; null for those who don't. */
  signups: ConferenceSignup[] | null;
  watch: ReactNode;
  broadcast: ReactNode;
}) {
  const { events, nights } = conference;
  // Whether the sign-ups' table shows: to staff who see supporters, once someone has signed up.
  const listed = signups !== null && signups.length > 0;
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
            <ListTable columns={eventColumns(now, !listed)} rows={events} rowKey={(event) => event.id} />
          ) : (
            <Empty>{copy.noEvents}</Empty>
          )}
        </Card>
        {signups && (
          <Card span={6} title={copy.signups.title} id="conference-signups">
            {listed ? (
              <ListTable
                columns={signupColumns(events)}
                rows={signups}
                rowKey={(signup) => String(signup.id)}
                foot={signupTotals(events, signups)}
              />
            ) : (
              <Empty>{copy.signups.none}</Empty>
            )}
          </Card>
        )}
      </Grid>
    </>
  );
}
