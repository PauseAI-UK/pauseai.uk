import { Fragment } from "react";
import { Tip } from "@/components/ui/Bubble";
import Tag, { type TagTone } from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import { eventSlot, nightRanges, type BedState } from "@/lib/conferences/conferences";
import type { SignupColumn, SignupDayStatus, SignupEventStatus, SupporterSignup } from "@/lib/conferences/signups";
import { staffDate, staffTime } from "@/lib/staff-time";
import { supportersCopy } from "@/lib/supporters/copy";
import { GUEST_TONES } from "../events/EventRecord";
import { eventHref } from "../events/EventsTable";
import { eventsCopy } from "../events/copy";
import { Card } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import { conferenceHref } from "./ConferencesList";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conference.signups;
/** The headings of a supporter's events, which a conference's they signed up for are listed under too. */
const theirs = supportersCopy.supporters.detail.columns;

/** Each state of a request for a bed, by its colour: waiting is for staff to decide. */
const BED_TONES: Record<BedState, TagTone | undefined> = { waiting: "blue", approved: "green", declined: undefined };

/** Where someone's request for a bed stands, as a tag; nothing for someone who asked for none. */
export function BedTag({ bed }: { bed: BedState | null }) {
  return bed && <Tag tone={BED_TONES[bed]}>{copy.beds[bed]}</Tag>;
}

/** The nights someone chose, or, once their bed is approved, that they haven't sent them yet; nothing before. */
export function SignupNights({ bed, nights }: { bed: BedState | null; nights: string[] | null }) {
  if (nights) return nightRanges(nights);
  return bed === "approved" && <Muted>{copy.nightsNotSent}</Muted>;
}

/** What the form's own answer for an event is called, and its colour: as Luma's status for it will be, once imported. */
const FROM_FORM: Record<SignupDayStatus, { words: string; tone: TagTone }> = {
  registered: { words: eventsCopy.event.statuses.approved, tone: "green" },
  pending: { words: eventsCopy.event.statuses.pending_approval, tone: "blue" },
  retrying: { words: copy.notOnLumaYet, tone: "amber" },
  "not-registered": { words: copy.notOnLuma, tone: "red" },
};

/** Where a sign-up stands for one event, in words: Luma's status for it, or what the form's registering came to. */
export function eventStatusWords(status: SignupEventStatus): string {
  return status.from === "form" ? FROM_FORM[status.status].words : eventsCopy.event.statuses[status.status];
}

/** Where a sign-up stands for one event, as a tag (eventStatusWords). */
function EventStatus({ status }: { status: SignupEventStatus | undefined }) {
  if (!status) return null;
  const tone = status.from === "form" ? FROM_FORM[status.status].tone : GUEST_TONES[status.status];
  return <Tag tone={tone}>{eventStatusWords(status)}</Tag>;
}

/** An event as a column of a conference's sign-ups: with how many are going to it. */
type EventColumn = SignupColumn & { going: number };

/**
 * An event's heading over its column of sign-ups: the day it starts, over
 * the time, as short as the tags under it, leading to the event's page, its
 * name a tip on it; and under it how many are going.
 */
function EventHeading({ event }: { event: EventColumn }) {
  const [day, time] = eventSlot(event.startAt).split(" ");
  return (
    <th>
      <Tip words={event.name} plain>
        <StaffLink href={eventHref(event.id)}>
          <span>
            {day}
            <br />
            {time}
          </span>
        </StaffLink>
      </Tip>
      <br />
      <Muted>{eventsCopy.events.lists.going(event.going)}</Muted>
    </th>
  );
}

/**
 * A column for each of a conference's `events`, headed by when it starts,
 * with where a sign-up stands for it: on the conference's page a row is one
 * of its sign-ups, and on a supporter's page their sign-up to it.
 */
export function signupEventColumns<Row extends { events: Record<string, SignupEventStatus> }>(
  events: EventColumn[],
): ListColumn<Row>[] {
  return events.map((event) => ({
    key: event.id,
    label: eventSlot(event.startAt),
    heading: <EventHeading key={event.id} event={event} />,
    short: true,
    cell: (signup) => <EventStatus status={signup.events[event.id]} />,
  }));
}

type ConferenceEvent = SupporterSignup["conference"]["events"][number];

/**
 * The events of a conference a supporter signed up for, as the events'
 * card over this one lists theirs: where they stand for it, which event,
 * leading to its page, and when it is, to the minute, as two may share a
 * day.
 */
function eventColumns({ events }: SupporterSignup): ListColumn<ConferenceEvent>[] {
  return [
    { key: "status", label: theirs.status, short: true, cell: (event) => <EventStatus status={events[event.id]} /> },
    {
      key: "event",
      label: theirs.event,
      words: "name",
      cell: (event) => <StaffLink href={eventHref(event.id)}>{event.name}</StaffLink>,
    },
    { key: "when", label: theirs.eventDate, short: true, cell: (event) => staffTime(event.startAt) },
  ];
}

/**
 * What else a sign-up says, in a line: when they signed up, where their
 * bed stands if they asked for one, and their nights, or that they haven't
 * sent them, once the bed is approved.
 */
function facts({ at, bed, nights }: SupporterSignup): string {
  return [
    `${copy.at} ${staffDate(at)}`,
    bed && `${copy.bed}: ${copy.beds[bed]}`,
    nights ? `${copy.nights}: ${nightRanges(nights)}` : bed === "approved" && `${copy.nights}: ${copy.nightsNotSent}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * A supporter's sign-ups to conferences, a card of their page, newest
 * first, each a part of its own: the conference, leading to its page, with
 * what else the sign-up says beside it (facts); then the conference's
 * events they chose or are registered for, as their events' card lists
 * events (eventColumns), which leaves these to this card. Nothing for
 * someone with none, as most have.
 */
export default function SupporterSignups({ signups }: { signups: SupporterSignup[] }) {
  if (signups.length === 0) return null;
  return (
    <Card title={conferencesCopy.supporter.title} id="conference-signups">
      {signups.map((signup) => (
        <Fragment key={`${signup.conference.slug} ${signup.at.toISOString()}`}>
          <p>
            <StaffLink href={conferenceHref(signup.conference.slug)}>{signup.conference.name}</StaffLink>{" "}
            <Muted>· {facts(signup)}</Muted>
          </p>
          <ListTable
            columns={eventColumns(signup)}
            rows={signup.conference.events.filter((event) => signup.events[event.id])}
            rowKey={(event) => event.id}
          />
        </Fragment>
      ))}
    </Card>
  );
}
