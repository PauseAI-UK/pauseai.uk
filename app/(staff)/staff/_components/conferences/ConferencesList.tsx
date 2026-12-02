import { Muted } from "@/components/ui/Text";
import { daysSpanned, eventSlot } from "@/lib/conferences/conferences";
import type { ConferenceSummary } from "@/lib/conferences/records.server";
import { monthsAndYears } from "@/lib/dated-groups";
import Counts from "../ui/Counts";
import DatedRows, { DatedRow, RowGroup, RowTitle, StandingSentence } from "../ui/DatedRows";
import Empty from "../ui/Empty";
import { eventsCopy } from "../events/copy";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conferences;

/** A conference's page on the staff site. */
export function conferenceHref(slug: string): string {
  return `/staff/conferences/${slug}`;
}

/**
 * One conference, a row: the days its events span, or that it has none
 * yet; its name, leading to its page, over how many events and nights it
 * has; and at the right how many people are going to any of them, over a
 * count for each event of those going to it, named by when it starts.
 * The counts lead nowhere: the row's one way on is to the conference,
 * whose page leads to each event.
 */
function Row({ conference }: { conference: ConferenceSummary }) {
  const { events } = conference;
  return (
    <DatedRow
      when={events.length > 0 ? daysSpanned(events[0].startAt, events[events.length - 1].startAt) : copy.noEvents}
      standing={
        events.length > 0 && (
          <>
            <StandingSentence tone="grey">{eventsCopy.events.lists.going(conference.going)}</StandingSentence>
            <Counts
              small
              counts={events.map((event) => ({ key: event.id, n: event.going, label: eventSlot(event.startAt) }))}
            />
          </>
        )
      }
    >
      <RowTitle href={conferenceHref(conference.slug)}>{conference.name}</RowTitle>
      <Muted>{copy.made(events.length, conference.nights)}</Muted>
    </DatedRow>
  );
}

/**
 * The list of conferences, built as the mailings list is: first those with
 * no events yet, then month and year sections, each conference under the
 * month its first event starts in, at `now`.
 */
export default function ConferencesList({ conferences, now }: { conferences: ConferenceSummary[]; now: string }) {
  if (conferences.length === 0) return <Empty>{copy.none}</Empty>;
  const starts = (conference: ConferenceSummary) => conference.events[0].startAt.toISOString();
  const none = conferences.filter((conference) => conference.events.length === 0);
  const dated = conferences.filter((conference) => conference.events.length > 0);
  return (
    <DatedRows>
      {none.length > 0 && (
        <RowGroup>
          {none.map((conference) => (
            <Row key={conference.slug} conference={conference} />
          ))}
        </RowGroup>
      )}
      {monthsAndYears(dated, starts, new Date(now)).map((group) => (
        <RowGroup key={group.key} id={`conferences-${group.key}`} heading={group.heading}>
          {group.items.map((conference) => (
            <Row key={conference.slug} conference={conference} />
          ))}
        </RowGroup>
      ))}
    </DatedRows>
  );
}
