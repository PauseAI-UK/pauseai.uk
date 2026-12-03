import { clearedPath } from "@/lib/staff-lists";
import { EVENTS_LIST } from "@/lib/events/list-search";
import { Fragment } from "react";
import Tag from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import { site } from "@/lib/content/site";
import type { EventHost, StaffEvent } from "@/lib/events/staff-events-list.server";
import { EVENTS_PAGE_SIZE, ownerNeeded, type EventsFound } from "@/lib/events/list";
import { eventVenue, type EventWhere } from "@/lib/events/venue";
import { BIG_EVENTS_TAG } from "@/lib/events/tags";
import { EVENT_GROUPINGS, EVENT_SORTS, type EventSort, type EventTab } from "@/lib/events/list-terms";
import type { EventsSearch } from "@/lib/events/list-search";
import { among, filtersPath, pageParam, type Params } from "@/lib/list-params";
import { parseSort, sortHref } from "@/lib/staff-sort";
import { staffDate } from "@/lib/staff-time";
import AlertIcon from "../ui/AlertIcon";
import { EventEdit, EventsEditing, type SaveEvent } from "./EventEdit";
import SortHeading from "../ui/SortHeading";
import StaffMember from "../ui/StaffMember";
import { filterChipClass } from "../ui/FilterBar";
import Choices from "../ui/Choices";
import ListFrame, { type ListColumn } from "../ui/ListFrame";
import Menu from "../ui/Menu";
import StaffLink from "../ui/StaffLink";
import Tabs from "../ui/Tabs";
import styles from "./EventsTable.module.css";
import ExternalLink from "../ui/ExternalLink";
import { eventsCopy } from "./copy";
import { supportersCopy } from "@/lib/supporters/copy";

const PATH = EVENTS_LIST.path;
const copy = eventsCopy.events;

/** Event `id`'s staff page, which its name in the table and the lists leads to. */
export function eventHref(id: string): string {
  return `/staff/events/${encodeURIComponent(id)}`;
}

/** Under the page's title: what it lists, and where the events come from, our calendar on Luma, which it links to. */
export function EventsIntro() {
  return (
    <>
      {copy.intro.before}
      <ExternalLink href={site.social.luma}>{copy.intro.link}</ExternalLink>
    </>
  );
}

/** The list's tab: Past, or Future for anything else. */
function eventTab(search: Pick<EventsSearch, "when">): EventTab {
  return search.when === "past" ? "past" : "future";
}

/** The list's filters as typed, the URL's, without the page. */
export function eventFiltersOf(search: EventsSearch): Params {
  const { page, filter, ...rest } = search as EventsSearch & { filter?: unknown };
  void page;
  void filter;
  return rest;
}

/** The tabs: Future and Past, keeping the filters and the grouping, each in its own default order. */
export function EventTabs({ search }: { search: EventsSearch }) {
  const filters = { ...eventFiltersOf(search), sort: "", dir: "" };
  return (
    <Tabs
      label={copy.tabs.label}
      tabs={[
        { key: "future", label: copy.tabs.future, href: filtersPath(PATH, filters, { when: "" }) },
        { key: "past", label: copy.tabs.past, href: filtersPath(PATH, filters, { when: "past" }) },
      ]}
      current={eventTab(search)}
    />
  );
}

/**
 * In the filter bar, after + Filter, a chip as a filter's: Group by, and
 * while the list is grouped, by which, filled; its menu, how the list shows
 * what the tab and filters find, as a table (none) or in lists by owner or
 * by tag, the one it's in marked. Each keeps the tab and filters, in the
 * tab's own order, from the first page.
 */
export function EventGroups({ search }: { search: EventsSearch }) {
  const filters = { ...eventFiltersOf(search), sort: "", dir: "" };
  const [group] = among([search.group], EVENT_GROUPINGS);
  const options = [
    { value: "", label: copy.group.choices.table },
    ...EVENT_GROUPINGS.map((value) => ({ value, label: copy.group.choices[value] })),
  ];
  return (
    <Menu
      id="event-groups"
      trigger={group ? filterChipClass.on : filterChipClass.off}
      label={group ? `${copy.group.chip}: ${copy.group.choices[group]}` : copy.group.chip}
    >
      <p className={filterChipClass.heading}>{copy.group.chip}</p>
      <Choices
        options={options}
        current={[group ?? ""]}
        href={(value) => filtersPath(PATH, filters, { group: value })}
      />
    </Menu>
  );
}

/**
 * An event's marks beside its name: taken off Luma, a big event, not
 * public, its guests needing approval, where it is shown only to them, and
 * asking them questions of its own.
 */
export function EventMarks({
  event,
}: {
  event: Pick<
    StaffEvent,
    "removed" | "tags" | "visibility" | "requireApproval" | "locationVisibility" | "customQuestions"
  >;
}) {
  return (
    <>
      {event.removed && <Tag>{copy.removed}</Tag>}
      {event.tags.includes(BIG_EVENTS_TAG) && <Tag>{BIG_EVENTS_TAG}</Tag>}
      {event.visibility !== "public" && <Tag tone="amber">{copy.visibility[event.visibility]}</Tag>}
      {event.requireApproval && <Tag tone="blue">{copy.requireApproval}</Tag>}
      {event.locationVisibility === "guests-only" && <Tag tone="blue">{copy.locationGuestsOnly}</Tag>}
      {event.customQuestions && <Tag tone="blue">{copy.customQuestions}</Tag>}
    </>
  );
}

/** An event's name in a table's row, leading to its page, with its marks beside it. */
export function EventName({ event }: { event: StaffEvent }) {
  return (
    <span className={styles.name}>
      <StaffLink href={eventHref(event.id)}>{event.name}</StaffLink>
      <EventMarks event={event} />
    </span>
  );
}

/**
 * What an event lacks, said: an error, in red, with a warning, when it's
 * still to come and on Luma (`needed`), as someone must see to it;
 * otherwise only said, in grey.
 */
export function Missing({ needed, children }: { needed: boolean; children: string }) {
  if (!needed) return <Muted>{children}</Muted>;
  return (
    <span className={styles.missing}>
      <AlertIcon tone="red" />
      {children}
    </span>
  );
}

/**
 * Who owns an event, by their address, which StaffMember breaks before its
 * @, so the column takes little room, leaving it to the hosts.
 */
export function Owner({ owner, needed }: { owner: string | null; needed: boolean }) {
  if (!owner) return <Missing needed={needed}>{copy.noOwner}</Missing>;
  return (
    <span className={styles.owner}>
      <StaffMember email={owner} />
    </span>
  );
}

/** An event's hosts, by name, in a line that wraps between them, each leading to their supporter's page once linked; never their email. */
export function Hosts({ hosts }: { hosts: EventHost[] }) {
  return (
    <span className={styles.hosts}>
      {hosts.map((host, i) => {
        const name = host.name || supportersCopy.supporters.noName;
        return (
          <Fragment key={i}>
            {i > 0 && ", "}
            <span>
              {host.supporterId ? <StaffLink href={`/staff/supporters/${host.supporterId}`}>{name}</StaffLink> : name}
            </span>
          </Fragment>
        );
      })}
    </span>
  );
}

/** Where an event is, as Luma's event page says it (lib/events/venue.ts). */
export function Venue({ event }: { event: EventWhere }) {
  return eventVenue(event);
}

/**
 * An event's tags on Luma, as the calendar shows them, or, with none,
 * saying so: in red while it's to come, as for no owner, as it should have
 * one.
 */
export function Tags({ tags, needed }: { tags: string[]; needed: boolean }) {
  if (tags.length === 0) return <Missing needed={needed}>{copy.noTag}</Missing>;
  return tags.join(", ");
}

/** The link to an event's Google Doc, opening in a new tab, or a dash: many events never have one. */
export function Doc({ doc }: { doc: string | null }) {
  if (!doc) return <Muted>–</Muted>;
  return <ExternalLink href={doc}>{copy.doc}</ExternalLink>;
}

/**
 * The events list's columns, in the order of a list read by time
 * (docs/style-guide.md, "Lists"): the day it starts; its name, leading to
 * its page, with its marks (EventMarks); its venue and its tags, as Luma
 * says them; how many are going; its hosts on Luma, for staff who see
 * supporters (`hosts`); then what we add, which its Edit button changes,
 * beside it: its owner and its Google Doc. On the Future tab, one on Luma
 * with no owner or no tag is an error. Every column but the tags, the
 * hosts and Edit sorts; by the doc, those with none come first.
 */
function eventColumns(
  search: EventsSearch,
  { staff, now, save, hosts }: { staff: readonly string[]; now: Date; save: SaveEvent; hosts: boolean },
): ListColumn<StaffEvent>[] {
  const tab = eventTab(search);
  const sort = parseSort(EVENT_SORTS[tab], "start", search.sort, search.dir);
  const heading = (key: EventSort, label: string) => (
    <SortHeading
      key={key}
      sortKey={key}
      current={sort}
      href={sortHref(PATH, eventFiltersOf(search), EVENT_SORTS[tab], sort, key)}
    >
      {label}
    </SortHeading>
  );
  const needed = (event: StaffEvent) => ownerNeeded(event, now);
  return [
    {
      key: "start",
      label: copy.columns.when,
      heading: heading("start", copy.columns.when),
      short: true,
      cell: (event) => staffDate(event.startAt),
    },
    {
      key: "name",
      label: copy.columns.name,
      heading: heading("name", copy.columns.name),
      words: "name",
      cell: (event) => <EventName event={event} />,
    },
    {
      key: "venue",
      label: copy.columns.venue,
      heading: heading("venue", copy.columns.venue),
      cell: (event) => <Venue event={event} />,
    },
    {
      key: "tags",
      label: copy.columns.tags,
      short: true,
      cell: (event) => <Tags tags={event.tags} needed={needed(event)} />,
    },
    {
      key: "going",
      label: copy.columns.going,
      heading: heading("going", copy.columns.going),
      short: true,
      cell: (event) => event.going,
    },
    ...(hosts
      ? [{ key: "hosts", label: copy.columns.hosts, cell: (event: StaffEvent) => <Hosts hosts={event.hosts} /> }]
      : []),
    {
      key: "owner",
      label: copy.owner,
      heading: heading("owner", copy.owner),
      cell: (event) => <Owner owner={event.owner} needed={needed(event)} />,
    },
    {
      key: "doc",
      label: copy.doc,
      heading: heading("doc", copy.doc),
      short: true,
      cell: (event) => <Doc doc={event.doc} />,
    },
    {
      key: "edit",
      label: "",
      end: true,
      cell: (event) => (
        <span className={styles.edit}>
          <EventEdit event={event} staff={staff} save={save} />
        </span>
      ),
    },
  ];
}

/**
 * The events the tab and filters find, in the list frame: a row each, in
 * the order chosen, and the way through the pages; when a search finds
 * none, but would among those taken off Luma, a link to them. Any staff
 * member can change an event's owner and doc, from its Edit button. Its
 * hosts are a column only for staff who see supporters (`hosts`).
 */
export default function EventsTable({
  found,
  search,
  staff,
  now,
  save,
  hosts,
}: {
  found: EventsFound;
  search: EventsSearch;
  staff: readonly string[];
  now: Date;
  save: SaveEvent;
  hosts: boolean;
}) {
  const filters = eventFiltersOf(search);
  return (
    <EventsEditing>
      <ListFrame
        count={copy.total(found.total)}
        total={found.total}
        page={Number(search.page) || 1}
        pages={found.pages}
        pageSize={EVENTS_PAGE_SIZE}
        href={(n) => filtersPath(PATH, filters, pageParam(n))}
        align="middle"
        columns={eventColumns(search, { staff, now, save, hosts })}
        rows={found.events}
        rowKey={(event) => event.id}
        empty={copy.noneFound}
        clear={clearedPath(EVENTS_LIST, search, ["when", "group"])}
      />
      {found.removed > 0 && (
        <p>
          <StaffLink href={filtersPath(PATH, filters, { mark: "removed" })}>
            {copy.removedMatches(found.removed)}
          </StaffLink>
        </p>
      )}
    </EventsEditing>
  );
}
