import type { Organisation } from "@/lib/organisations";
import { Muted } from "@/components/ui/Text";
import { daysSpanned, eventSlot } from "@/lib/conferences/conferences";
import type { ConferenceSummary } from "@/lib/conferences/records.server";
import { monthsAndYears } from "@/lib/dated-groups";
import { reviewHref } from "@/lib/conferences/waiting";
import { eventHref } from "@/lib/staff-sections";
import DatedRows, { DatedRow, RowGroup, RowTitle, StandingSentence } from "../ui/DatedRows";
import { NeedsAndFine } from "../mailings/CopyCounts";
import Empty from "../ui/Empty";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conferences;

/** A conference's page on the staff site. */
export function conferenceHref(id: number): string {
  return `/staff/outreach/conferences/${id}`;
}

/**
 * How a conference stands, at its row's right, as a broadcast's does: a
 * sentence, how many have signed up, or that it's over once its last event
 * has started by `now`; under it, those waiting for staff to decide a place,
 * leading to their review, or a bed, leading to the conference; then how
 * many are going to each event, folded behind how many that is, each
 * leading to its event.
 */
function Standing({
  conference,
  now,
  organisation,
}: {
  conference: ConferenceSummary;
  now: Date;
  organisation: Organisation;
}) {
  const { events } = conference;
  const over = events[events.length - 1].startAt < now;
  return (
    <>
      <StandingSentence tone={over ? "grey" : "green"}>
        {over ? copy.over(conference.signedUp) : copy.signedUp(conference.signedUp)}
      </StandingSentence>
      <NeedsAndFine
        counts={[
          {
            key: "places",
            n: conference.placesWaiting,
            label: copy.placesToDecide(conference.placesWaiting),
            tone: "blue",
            href: reviewHref(conference.id),
          },
          {
            key: "beds",
            n: conference.bedsWaiting,
            label: copy.bedsToDecide(conference.bedsWaiting),
            tone: "blue",
            href: reviewHref(conference.id),
          },
          ...events.map((event) => ({
            key: event.id,
            n: event.going,
            label: copy.goingTo(eventSlot(event.startAt, organisation)),
            tone: "grey" as const,
            href: eventHref(event.id),
          })),
        ]}
      />
    </>
  );
}

/**
 * One conference, a row: the days its events span, or that it has none
 * yet; its name, leading to its page, over how many events and nights it
 * has; and at the right, for
 * one with events, how it stands (Standing).
 */
function Row({
  conference,
  now,
  organisation,
}: {
  conference: ConferenceSummary;
  now: Date;
  organisation: Organisation;
}) {
  const { events } = conference;
  return (
    <DatedRow
      when={
        events.length > 0
          ? daysSpanned(events[0].startAt, events[events.length - 1].startAt, organisation)
          : copy.noEvents
      }
      standing={events.length > 0 && <Standing organisation={organisation} conference={conference} now={now} />}
    >
      <RowTitle href={conferenceHref(conference.id)}>{conference.name}</RowTitle>
      <Muted>{copy.made(events.length, conference.nights)}</Muted>
    </DatedRow>
  );
}

/**
 * The list of conferences, built as the mailings list is: first those with
 * no events yet, then month and year sections, each conference under the
 * month its first event starts in, at `now`.
 */
export default function ConferencesList({
  conferences,
  now,
  organisation,
}: {
  conferences: ConferenceSummary[];
  now: string;
  organisation: Organisation;
}) {
  if (conferences.length === 0) return <Empty>{copy.none}</Empty>;
  const starts = (conference: ConferenceSummary) => conference.events[0].startAt.toISOString();
  const none = conferences.filter((conference) => conference.events.length === 0);
  const dated = conferences.filter((conference) => conference.events.length > 0);
  return (
    <DatedRows>
      {none.length > 0 && (
        <RowGroup>
          {none.map((conference) => (
            <Row organisation={organisation} key={conference.id} conference={conference} now={new Date(now)} />
          ))}
        </RowGroup>
      )}
      {monthsAndYears(dated, starts, new Date(now), organisation).map((group) => (
        <RowGroup key={group.key} id={`conferences-${group.key}`} heading={group.heading}>
          {group.items.map((conference) => (
            <Row organisation={organisation} key={conference.id} conference={conference} now={new Date(now)} />
          ))}
        </RowGroup>
      ))}
    </DatedRows>
  );
}
