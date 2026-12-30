import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import type { StaffEvent } from "@/lib/events/staff-events-list.server";
import {
  EVENT_LIST_SHOWS,
  eventListColumns,
  eventsByOwner,
  eventsByTag,
  ownerNeeded,
  type EventList,
  type EventsFound,
} from "@/lib/events/list";
import { EVENT_GROUPINGS, type EventGrouping } from "@/lib/events/list-terms";
import { among } from "@/lib/list-params";
import type { EventsSearch } from "@/lib/events/list-search";
import AlertIcon from "../ui/AlertIcon";
import { EventEdit, EventsEditing, type SaveEvent } from "./EventEdit";
import EventsTable, { EventMarks, Missing, Venue } from "./EventsTable";
import Empty from "../ui/Empty";
import ExternalLink from "../ui/ExternalLink";
import Grid, { Card, Column } from "../ui/Grid";
import Rows, { Row } from "../ui/Rows";
import StaffLink from "../ui/StaffLink";
import StaffMember from "../ui/StaffMember";
import { staffDate } from "@/lib/staff-time";
import styles from "./EventColumns.module.css";
import tableStyles from "./EventsTable.module.css";
import { eventsCopy } from "./copy";

const copy = eventsCopy.events;

/**
 * What a line says under an event's name, whichever list it's in: its
 * venue; with no tag, that it has none, in red if one's `needed` and its
 * organisation's calendar tags its events; then who
 * owns it, in red if no one does and one's `needed`, except in a list by
 * owner, whose heading says.
 */
function Detail({ event, grouping, needed }: { event: StaffEvent; grouping: EventGrouping; needed: boolean }) {
  return (
    <>
      <Venue event={event} />
      {event.tags.length === 0 && <Missing needed={needed && event.calendarTagged}>{copy.noTag}</Missing>}
      {grouping === "owner" ? null : event.owner ? (
        <strong>
          <StaffMember email={event.owner} />
        </strong>
      ) : (
        <Missing needed={needed}>{copy.noOwner}</Missing>
      )}
    </>
  );
}

/**
 * A list of events, a card: its title what they share, with how many at its
 * right; a row each, its first few, the rest in a fold. `noOwner` for the list
 * of those with no owner, in red when one of them still needs one (`needed`).
 * `where` tells this list's Edit bubbles from those of the same event in
 * another, and names its card.
 */
function List({
  list,
  noOwner,
  needed,
  grouping,
  where,
  staff,
  save,
  organisation,
}: {
  list: EventList;
  noOwner: boolean;
  needed: (event: StaffEvent) => boolean;
  grouping: EventGrouping;
  where: string;
  staff: readonly string[];
  save: SaveEvent;
  organisation: Organisation;
}) {
  const line = (event: StaffEvent) => (
    <Row
      key={event.id}
      lead={<span className={styles.day}>{staffDate(event.startAt, organisation, undefined, event.timeZone)}</span>}
      second={
        <span className={styles.detail}>
          <Detail event={event} grouping={grouping} needed={needed(event)} />
          <span>{copy.lists.going(event.going)}</span>
          {event.doc && <ExternalLink href={event.doc}>{copy.doc}</ExternalLink>}
        </span>
      }
      end={
        <span className={styles.edit}>
          <EventEdit event={event} staff={staff} save={save} where={where} />
        </span>
      }
    >
      <span className={tableStyles.inline}>
        <StaffLink href={staffHref.event(event.id)}>{event.name}</StaffLink>
        <EventMarks event={event} />
      </span>
    </Row>
  );
  return (
    <Card
      id={`events-${where}title`}
      title={
        <span className={noOwner ? `${styles.title} ${styles.noOwner}` : styles.title}>
          {noOwner && <AlertIcon tone="red" />}
          {/* An owner's list is titled by who they are; the list of those with none, by saying so. */}
          {grouping === "owner" && list.title !== copy.noOwner ? <StaffMember email={list.title} /> : list.title}
        </span>
      }
      action={<span className={styles.count}>{list.events.length}</span>}
    >
      <Rows>{list.events.slice(0, EVENT_LIST_SHOWS).map(line)}</Rows>
      {list.events.length > EVENT_LIST_SHOWS && (
        <details className={styles.more}>
          <summary>{copy.lists.more(list.events.length - EVENT_LIST_SHOWS)}</summary>
          <Rows>{list.events.slice(EVENT_LIST_SHOWS).map(line)}</Rows>
        </details>
      )}
    </Card>
  );
}

/**
 * What the tab and filters find, `events`, in lists by owner or by tag, each a
 * card, in the tab's order, in two columns, each half the grid, one column below its
 * breakpoint, under how many there are. Any staff
 * member can change an event's owner and doc, from its Edit button. An event in
 * two lists is listed in full in each. An event to come on Luma with no owner,
 * at `now`, is an error.
 */
export default function EventColumns({
  events,
  grouping,
  staff,
  now,
  save,
  organisation,
}: {
  events: StaffEvent[];
  grouping: EventGrouping;
  staff: readonly string[];
  now: Date;
  save: SaveEvent;
  organisation: Organisation;
}) {
  if (events.length === 0) return <Empty>{copy.noneFound}</Empty>;
  const lists = grouping === "owner" ? eventsByOwner(events) : eventsByTag(events, organisation.events);
  const needed = (event: StaffEvent) => ownerNeeded(event, now, organisation);
  return (
    <EventsEditing>
      <p className={styles.found}>
        <strong>{copy.total(events.length)}</strong>
      </p>
      <Grid>
        {eventListColumns(lists).map((column, i) => (
          <Column key={i} span={3}>
            {column.map((list) => (
              <List
                organisation={organisation}
                key={list.title}
                list={list}
                noOwner={grouping === "owner" && list.title === copy.noOwner && list.events.some(needed)}
                needed={needed}
                grouping={grouping}
                where={`${lists.indexOf(list)}-`}
                staff={staff}
                save={save}
              />
            ))}
          </Column>
        ))}
      </Grid>
    </EventsEditing>
  );
}

/**
 * What the tab and filters find, as the URL asks: in lists by its grouping, or
 * a table (EventsTable).
 */
export function EventsList(props: {
  found: EventsFound;
  search: EventsSearch;
  staff: readonly string[];
  now: Date;
  save: SaveEvent;
  organisation: Organisation;
}) {
  const { found, search, staff, now, save, organisation } = props;
  const grouping = among([search.group], EVENT_GROUPINGS)[0];
  if (!grouping) return <EventsTable {...props} />;
  return (
    <EventColumns
      organisation={organisation}
      events={found.events}
      grouping={grouping}
      staff={staff}
      now={now}
      save={save}
    />
  );
}
