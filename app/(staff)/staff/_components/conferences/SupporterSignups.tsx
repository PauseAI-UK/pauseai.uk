import { Fragment } from "react";
import Tag, { type TagTone } from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import { eventSlot, nightRanges, type BedState } from "@/lib/conferences/conferences";
import type { SignupColumn, SignupDayStatus, SignupEventStatus, SupporterSignup } from "@/lib/conferences/signups";
import { staffDate } from "@/lib/staff-time";
import { GUEST_TONES } from "../events/EventRecord";
import { eventsCopy } from "../events/copy";
import { Card } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import { conferenceHref } from "./ConferencesList";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conference.signups;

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
  "not-registered": { words: copy.notOnLuma, tone: "red" },
};

/** Where a sign-up stands for one event, as a tag: Luma's status for it, or what the form's registering came to. */
function EventStatus({ status }: { status: SignupEventStatus | undefined }) {
  if (!status) return null;
  if (status.from === "form") return <Tag tone={FROM_FORM[status.status].tone}>{FROM_FORM[status.status].words}</Tag>;
  return <Tag tone={GUEST_TONES[status.status]}>{eventsCopy.event.statuses[status.status]}</Tag>;
}

/**
 * An event's heading over its column of sign-ups: the day it starts, over
 * the time, as short as the tags under it. Its name shows on hover.
 */
function EventHeading({ event }: { event: SignupColumn }) {
  const [day, time] = eventSlot(event.startAt).split(" ");
  return (
    <th title={event.name}>
      {day}
      <br />
      {time}
    </th>
  );
}

/**
 * A column for each of a conference's `events`, headed by when it starts,
 * with where a sign-up stands for it: on the conference's page a row is one
 * of its sign-ups, and on a supporter's page their sign-up to it.
 */
export function signupEventColumns<Row extends { events: Record<string, SignupEventStatus> }>(
  events: SignupColumn[],
): ListColumn<Row>[] {
  return events.map((event) => ({
    key: event.id,
    label: eventSlot(event.startAt),
    heading: <EventHeading key={event.id} event={event} />,
    short: true,
    cell: (signup) => <EventStatus status={signup.events[event.id]} />,
  }));
}

/**
 * A supporter's sign-ups to one conference's columns, as the conference's
 * page has them, but for who: when they signed up; a column for each of
 * its events; their bed; and their nights, which wrap in the card's width.
 */
function columns({ conference }: SupporterSignup): ListColumn<SupporterSignup>[] {
  return [
    { key: "at", label: copy.at, short: true, cell: (signup) => staffDate(signup.at) },
    ...signupEventColumns<SupporterSignup>(conference.events),
    { key: "bed", label: copy.bed, short: true, cell: (signup) => <BedTag bed={signup.bed} /> },
    { key: "nights", label: copy.nights, cell: (signup) => <SignupNights {...signup} /> },
  ];
}

/** Sign-ups by their conference, in the order given: a supporter under two addresses may have signed up twice for one. */
function byConference(signups: SupporterSignup[]): SupporterSignup[][] {
  const groups = new Map<string, SupporterSignup[]>();
  for (const signup of signups)
    groups.set(signup.conference.slug, [...(groups.get(signup.conference.slug) ?? []), signup]);
  return [...groups.values()];
}

/**
 * A supporter's sign-ups to conferences, a card of their page, newest
 * first. Each conference is named over a table of its own, as every one
 * has events of its own, the name leading to its page; the table has a row
 * for each time they signed up for it: when, where they stand for each of
 * its events, where their bed stands and the nights they chose. Nothing
 * for someone with none, as most have.
 */
export default function SupporterSignups({ signups }: { signups: SupporterSignup[] }) {
  if (signups.length === 0) return null;
  return (
    <Card title={conferencesCopy.supporter.title} id="conference-signups">
      {byConference(signups).map((rows) => {
        const { slug, name } = rows[0].conference;
        return (
          <Fragment key={slug}>
            <h3>
              <StaffLink href={conferenceHref(slug)}>{name}</StaffLink>
            </h3>
            <ListTable columns={columns(rows[0])} rows={rows} rowKey={({ at }) => at.toISOString()} />
          </Fragment>
        );
      })}
    </Card>
  );
}
