import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import { Fragment } from "react";
import { Tip } from "@/components/ui/Bubble";
import Tag, { type TagTone } from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import {
  eventSlot,
  eventSlotParts,
  nightDays,
  nightList,
  nightParts,
  type BedState,
} from "@/lib/conferences/conferences";
import type { SignupColumn, SignupDayStatus, SignupEventStatus, SupporterSignup } from "@/lib/conferences/signups";
import { staffDate, staffTime } from "@/lib/staff-time";
import { supportersCopy } from "../supporters/copy";
import { GUEST_TONES } from "../events/EventRecord";
import { eventsCopy } from "../events/copy";
import NavIcon from "../shell/NavIcon";
import { Card } from "../ui/Grid";
import IconText from "../ui/IconText";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import { conferenceHref } from "./ConferencesList";
import { conferencesCopy } from "./copy";
import styles from "./SupporterSignups.module.css";

const copy = conferencesCopy.conference.signups;
/** The headings of a supporter's events, which a conference's they signed up for are listed under too. */
const theirs = supportersCopy.supporters.detail.columns;

/** Each state of a request for a bed, by its colour: waiting is for staff to decide. */
const BED_TONES: Record<BedState, TagTone | undefined> = { waiting: "blue", approved: "green", declined: undefined };

/**
 * The shape of a status's mark, by its colour, as its tag would have it:
 * a tick for green, done; a clock for blue or amber, waiting; an
 * exclamation for red, gone wrong; and a cross for one with no colour,
 * turned down.
 */
const MARKS: Record<TagTone | "grey", string> = {
  green: "M20 6 9 17 4 12",
  blue: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  amber: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2",
  red: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v6M12 16.5v.5",
  grey: "M6 6l12 12M18 6 6 18",
};

/**
 * A status as a mark in place of its tag, for a table with a column of
 * them, which a tag would make wide: its shape and colour by its `tone`
 * (MARKS), and its `words` its name, and a tip on hover or focus.
 */
export function StatusMark({ tone, words }: { tone: TagTone | undefined; words: string }) {
  return (
    <Tip words={words} plain>
      <svg className={`${styles.mark} ${styles[tone ?? "grey"]}`} viewBox="0 0 24 24" role="img" aria-label={words}>
        <path d={MARKS[tone ?? "grey"]} />
      </svg>
    </Tip>
  );
}

/** A bed, drawn in strokes as the sidebar's icons are, for the accommodation's group of columns. */
const BED = (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" />
    <circle cx="7" cy="11" r="2" />
  </svg>
);

/**
 * What heads a group of the sign-ups' columns: the events, with the
 * sidebar's icon for events, or the accommodation, with a bed.
 */
export function GroupHeading({ of }: { of: "events" | "accommodation" }) {
  return of === "events" ? (
    <IconText icon={<NavIcon id="outreach/events" />}>{conferencesCopy.conference.events}</IconText>
  ) : (
    <IconText icon={BED}>{copy.bed}</IconText>
  );
}

/** Where someone's request for a bed stands, as a mark (StatusMark); nothing for someone who asked for none. */
export function BedMark({ bed }: { bed: BedState | null }) {
  return bed && <StatusMark tone={BED_TONES[bed]} words={copy.beds[bed]} />;
}

/**
 * The nights someone chose, as a strip of a square for each night the
 * conference `offers`, filled for a night they chose, so the rows line up
 * under the nights' heading (NightsHeading) and a gap shows; or, once their
 * bed is approved, that they haven't sent them yet; nothing before.
 */
export function SignupNights({
  bed,
  nights,
  offers,
  organisation,
}: {
  bed: BedState | null;
  nights: string[] | null;
  offers: readonly string[];
  organisation: Organisation;
}) {
  if (!nights) return bed === "approved" && <Muted>{copy.nightsNotSent}</Muted>;
  return (
    <span className={styles.strip} role="img" aria-label={nightList(nights, organisation)}>
      {offers.map((night) => (
        <span key={night} className={nights.includes(night) ? styles.chosen : styles.night} />
      ))}
    </span>
  );
}

/**
 * The heading over the sign-ups' nights (SignupNights): its name, then each
 * night the conference `offers`, its weekday over its day of the month.
 */
export function NightsHeading({ offers, organisation }: { offers: readonly string[]; organisation: Organisation }) {
  return (
    <th>
      {copy.nights}
      <span className={styles.strip}>
        {offers.map((night) => {
          const { weekday, day } = nightParts(night, organisation);
          return (
            <span key={night} className={styles.day}>
              <span>{weekday}</span>
              <span>{day}</span>
            </span>
          );
        })}
      </span>
    </th>
  );
}

/**
 * The nights' total, under their heading: how many approved `beds` each
 * night the conference `offers` needs, from every sign-up, a number in line
 * with its night's squares, said in full on hover.
 */
export function NightsTotal({ offers, beds }: { offers: readonly string[]; beds: Record<string, number> }) {
  return (
    <span className={styles.strip}>
      {offers.map((night) => {
        const needed = beds[night] ?? 0;
        return (
          <Tip key={night} words={copy.bedsOn(needed)} plain>
            <span className={styles.beds}>{needed}</span>
          </Tip>
        );
      })}
    </span>
  );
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
function EventStatus({ status }: { status: SignupEventStatus }) {
  const tone = status.from === "form" ? FROM_FORM[status.status].tone : GUEST_TONES[status.status];
  return <Tag tone={tone}>{eventStatusWords(status)}</Tag>;
}

/** Where a sign-up stands for one event, as a mark (StatusMark, eventStatusWords). */
function EventMark({ status }: { status: SignupEventStatus | undefined }) {
  if (!status) return null;
  const tone = status.from === "form" ? FROM_FORM[status.status].tone : GUEST_TONES[status.status];
  return <StatusMark tone={tone} words={eventStatusWords(status)} />;
}

/** An event as a column of a conference's sign-ups: with how many are going to it. */
type EventColumn = SignupColumn & { going: number };

/**
 * An event's heading over its column of sign-ups: the day it starts, over
 * the time, leading to the event's page, its name a tip on it.
 */
function EventHeading({ event, organisation }: { event: EventColumn; organisation: Organisation }) {
  const { weekday: day, time } = eventSlotParts(event.startAt, organisation);
  return (
    <th>
      <Tip words={event.name} plain>
        <StaffLink href={staffHref.event(event.id)}>
          <span>
            {day}
            <br />
            {time}
          </span>
        </StaffLink>
      </Tip>
    </th>
  );
}

/**
 * A column for each of a conference's `events`, grouped as its events,
 * headed by when it starts, with where a sign-up stands for it as a mark
 * (EventMark), and in the totals how many are going to it.
 */
export function signupEventColumns<Row extends { events: Record<string, SignupEventStatus> }>(
  events: EventColumn[],
  organisation: Organisation,
): ListColumn<Row>[] {
  return events.map((event) => ({
    key: event.id,
    label: eventSlot(event.startAt, organisation),
    heading: <EventHeading organisation={organisation} key={event.id} event={event} />,
    group: conferencesCopy.conference.events,
    groupHeading: <GroupHeading of="events" />,
    total: eventsCopy.events.lists.going(event.going),
    short: true,
    cell: (signup) => <EventMark status={signup.events[event.id]} />,
  }));
}

type ConferenceEvent = SupporterSignup["conference"]["events"][number];

/**
 * The events of a conference a supporter signed up for, as the events'
 * card over this one lists theirs: where they stand for it, which event,
 * leading to its page, and when it is, to the minute, as two may share a
 * day.
 */
function eventColumns({ events }: SupporterSignup, organisation: Organisation): ListColumn<ConferenceEvent>[] {
  return [
    { key: "status", label: theirs.status, short: true, cell: (event) => <EventStatus status={events[event.id]} /> },
    {
      key: "event",
      label: theirs.event,
      words: "name",
      cell: (event) => <StaffLink href={staffHref.event(event.id)}>{event.name}</StaffLink>,
    },
    { key: "when", label: theirs.eventDate, short: true, cell: (event) => staffTime(event.startAt, organisation) },
  ];
}

/**
 * What else a sign-up says, in a line: when they signed up, where their
 * bed stands if they asked for one, and their nights, as the conference's
 * band says its own, "5 nights: 4, 5, 6, 7, 8 Mar", or that they haven't
 * sent them, once the bed is approved.
 */
function facts({ at, bed, nights }: SupporterSignup, organisation: Organisation): string {
  return [
    `${copy.at} ${staffDate(at, organisation)}`,
    bed && `${copy.bed}: ${copy.beds[bed]}`,
    nights
      ? conferencesCopy.conference.nightsOffered(nights.length, nightDays(nights, organisation))
      : bed === "approved" && `${copy.nights}: ${copy.nightsNotSent}`,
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
export default function SupporterSignups({
  signups,
  organisation,
}: {
  signups: SupporterSignup[];
  organisation: Organisation;
}) {
  if (signups.length === 0) return null;
  return (
    <Card title={conferencesCopy.supporter.title} id="conference-signups">
      {signups.map((signup) => (
        <Fragment key={`${signup.conference.id} ${signup.at.toISOString()}`}>
          <p>
            <StaffLink href={conferenceHref(signup.conference.id)}>{signup.conference.name}</StaffLink>{" "}
            <Muted>· {facts(signup, organisation)}</Muted>
          </p>
          <ListTable
            columns={eventColumns(signup, organisation)}
            rows={signup.conference.events.filter((event) => signup.events[event.id])}
            rowKey={(event) => event.id}
          />
        </Fragment>
      ))}
    </Card>
  );
}
