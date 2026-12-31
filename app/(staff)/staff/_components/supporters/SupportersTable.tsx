import { regionsOf, type Organisation } from "@/lib/organisations";
import type { ReactNode } from "react";
import StaffLink from "../ui/StaffLink";
import { Muted } from "@/components/ui/Text";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import {
  CHANNELS,
  channelOf,
  contactStates as readStates,
  type Channel,
  type ContactPermission,
  type ContactState,
} from "@/lib/supporters/contact-permissions";
import type { SupportersPage } from "@/lib/supporters/records.server";
import type { SupportersSearch } from "@/lib/supporters/list-search";
import { anyAndNone, filtersPath, pageParam, valuesOf, type Params } from "@/lib/list-params";
import { phoneWords } from "@/lib/phone";
import { datesHeldTogether, staffDate } from "@/lib/staff-time";
import { sortHref } from "@/lib/staff-sort";
import { clearedPath } from "@/lib/staff-lists";
import type { SupporterSort } from "@/lib/supporters/list-search";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";
import {
  registrationStatus,
  supporterShows,
  SUPPORTERS_PAGE_SIZE,
  type SupporterPlaceName,
  type SupporterRow,
} from "@/lib/supporters/supporters";
import { ContactLink, permissionReason } from "./PermissionTiles";
import SortHeading from "../ui/SortHeading";
import SubscriptionBadges, { subscriptionWords } from "./SubscriptionBadges";
import SupporterBadges, { supporterBadgeWords } from "./SupporterBadges";
import ListFrame, { type ListColumn } from "../ui/ListFrame";
import When from "../ui/When";
import type { Contact } from "@/lib/vcard";
import styles from "./SupportersTable.module.css";
import { Tip } from "@/components/ui/Bubble";
import { supportersCopy } from "./copy";

const PATH = SUPPORTERS_LIST.path;
const copy = supportersCopy.supporters;

/** The list's filters as typed, the URL's, without the page or the notices. */
export function supporterFiltersOf(search: SupportersSearch): Params {
  const { page, erased, why, filter, ...rest } = search as SupportersSearch & { filter?: unknown };
  void page;
  void erased;
  void why;
  void filter;
  return rest;
}

/** Where a supporter is: faint when it's only where an event they went to was. */
function Place({ place }: { place: SupporterPlaceName }) {
  return place.basis === "event" ? <Muted>{place.name}</Muted> : place.name;
}

/** The answers the Consent filter finds, but those it leaves out. */
function contactStates(search: Pick<SupportersSearch, "contact">): ContactState[] {
  return anyAndNone(valuesOf(search.contact), readStates)[0] ?? [];
}

/** A supporter's answers by `channel` that the Consent filter finds (`states`). */
function answersFound(states: ContactState[], channel: Channel, s: SupporterRow): ContactPermission[] {
  return s.permissions.filter(
    (p) =>
      p.channel === channel &&
      states.some(
        (state) =>
          state.way === p.way &&
          state.topic === p.topic &&
          (!state.send || state.send === p.send) &&
          (!state.reason || state.reason === p.reason),
      ),
  );
}

/**
 * A supporter's addresses, or numbers, by `channel`, that have an answer
 * the Consent filter finds (`states`), each once.
 */
function contactsFound(states: ContactState[], channel: Channel, s: SupporterRow): string[] {
  return [...new Set(answersFound(states, channel, s).map((p) => p.address))];
}

/**
 * Why each answer the Consent filter finds (`states`) is what it is, an
 * address's before a number's, in the order their columns list them.
 */
function reasonsFound(states: ContactState[], s: SupporterRow, organisation: Organisation): string[] {
  return CHANNELS.flatMap((channel) => answersFound(states, channel, s)).map((permission) =>
    permissionReason(permission, organisation),
  );
}

/** The region a supporter's place is in, a nation or a state, in words, or null where we don't know it. */
function regionOf(s: SupporterRow, organisation: Organisation): string | null {
  return (s.place?.region && regionsOf(organisation).names[s.place.region]) || null;
}

/**
 * A supporter's addresses, or numbers, by `channel`, whose answer the
 * Consent filter finds (`states`), each once: a link to contact them by the
 * way of an answer that's a yes, a WhatsApp link before a call's, and words
 * where none is.
 */
function FoundAddresses({
  states,
  channel,
  s,
  organisation,
}: {
  states: ContactState[];
  channel: Channel;
  s: SupporterRow;
  organisation: Organisation;
}) {
  const found = answersFound(states, channel, s);
  return contactsFound(states, channel, s).map((address) => {
    const ways = found.filter((p) => p.address === address && p.send === "yes").map((p) => p.way);
    const way = ways.includes("email") ? "email" : ways.includes("text") ? "text" : ways[0];
    const words = channel === "email" ? address : phoneWords(address, organisation.country);
    return (
      <div key={address}>{way ? <ContactLink address={address} way={way} organisation={organisation} /> : words}</div>
    );
  });
}

/** Reasons in a cell, a line each, the date in each held together where the line wraps. */
function Reasons({ reasons }: { reasons: string[] }) {
  return reasons.map((reason, i) => <div key={i}>{datesHeldTogether(reason)}</div>);
}

/**
 * The supporters list's columns: who they are (their name; with the
 * Subscriptions filter by email or phone, their addresses or numbers whose
 * answer it finds; where they are); what they are to us and what we'd
 * email them about, as lozenges; with the Consent filter, the reason for
 * each answer it finds;
 * how many events, letters and broadcasts, each where the organisation
 * has that part (supporterShows()); and when we first saw them and last saw
 * them do something. The Nation or State filter, leaving some out or finding more
 * than one, adds the one they're in, after where they are. The Event
 * filter, finding those at events, adds how
 * each registration for them stands, named when there's more than one
 * event; the Campaign filter, finding those who wrote, when they first
 * wrote in it. A download has the same columns.
 */
export function supporterColumns(search: SupportersSearch, organisation: Organisation): ListColumn<SupporterRow>[] {
  const [events] = anyAndNone(valuesOf(search.event), (values) => values);
  const [nations, notNations] = anyAndNone(valuesOf(search.nation), (values) => values);
  const states = contactStates(search);
  const named = (events?.length ?? 0) > 1;
  const wrote = Boolean(search.campaign.trim()) && search.wrote !== "no";
  // The MP filter finding those with an MP, any or those chosen, rather than leaving them out.
  const [mpFound] = anyAndNone(valuesOf(search.mp), (values) => values);
  const sort = SUPPORTERS_LIST.sort(search);
  const shows = supporterShows(organisation);
  const heading = (key: SupporterSort, label: string) => (
    <SortHeading
      key={key}
      sortKey={key}
      current={sort}
      href={sortHref(PATH, supporterFiltersOf(search), SUPPORTERS_LIST.columns, sort, key)}
    >
      {label}
    </SortHeading>
  );
  const columns: (ListColumn<SupporterRow> | false)[] = [
    {
      key: "name",
      label: copy.columns.name,
      heading: heading("name", copy.columns.name),
      words: "name",
      text: (s) => s.name,
      cell: (s) => <StaffLink href={`${PATH}/${s.id}`}>{s.name ?? copy.noName}</StaffLink>,
    },
    states.some((state) => channelOf(state.way) === "email") && {
      key: "email",
      label: copy.columns.email,
      text: (s) => contactsFound(states, "email", s).join("; "),
      cell: (s) => <FoundAddresses states={states} channel="email" s={s} organisation={organisation} />,
    },
    states.some((state) => channelOf(state.way) === "phone") && {
      key: "phone",
      label: copy.columns.phone,
      short: true,
      text: (s) => contactsFound(states, "phone", s).join("; "),
      cell: (s) => <FoundAddresses states={states} channel="phone" s={s} organisation={organisation} />,
    },
    {
      key: "place",
      label: copy.columns.place,
      short: true,
      text: (s) => s.place?.name ?? null,
      cell: (s) => s.place && <Place place={s.place} />,
    },
    (Boolean(notNations) || (nations?.length ?? 0) > 1) && {
      key: "nation",
      label: regionsOf(organisation).label,
      short: true,
      text: (s) => regionOf(s, organisation),
      cell: (s) => regionOf(s, organisation),
    },
    {
      key: "badges",
      label: copy.columns.badges,
      text: supporterBadgeWords,
      cell: (s) => <SupporterBadges supporter={s} />,
    },
    {
      key: "subscriptions",
      label: copy.columns.subscriptions,
      text: (s) => subscriptionWords(s.permissions, organisation.consent),
      cell: (s) => (
        <div className={styles.badges}>
          <SubscriptionBadges permissions={s.permissions} consent={organisation.consent} />
        </div>
      ),
    },
    states.length > 0 && {
      key: "consentReason",
      label: copy.columns.consentReason,
      words: "line",
      text: (s) => reasonsFound(states, s, organisation).join("; "),
      cell: (s) => <Reasons reasons={reasonsFound(states, s, organisation)} />,
    },
    shows.events && {
      key: "events",
      label: copy.columns.events,
      heading: heading("events", copy.columns.events),
      short: true,
      text: (s) => s.events,
      cell: (s) => s.events,
    },
    Boolean(events) && {
      key: "registrations",
      label: copy.columns.registrations,
      text: (s) =>
        (s.registrations ?? [])
          .map((r) => (named ? `${r.event}: ${registrationStatus(r.status)}` : registrationStatus(r.status)))
          .join("; "),
      cell: (s) => (
        <ul className={styles.registrations}>
          {(s.registrations ?? []).map((r, i) => (
            <li key={i}>
              {named && <Muted>{r.event}: </Muted>}
              {registrationStatus(r.status)}
            </li>
          ))}
        </ul>
      ),
    },
    Boolean(mpFound) && {
      key: "mp",
      label: copy.columns.mp,
      text: (s) => (s.mp ? staffVocabulary.mpChoice(s.mp.name, s.mp.constituency) : ""),
      // Their name alone, as the column is narrow: the constituency in its tip, and in the download.
      cell: (s) =>
        s.mp && (
          <Tip words={s.mp.constituency} plain>
            <span>{s.mp.name}</span>
          </Tip>
        ),
    },
    shows.letters && {
      key: "letters",
      label: copy.columns.letters,
      heading: heading("letters", copy.columns.letters),
      short: true,
      text: (s) => s.letters,
      cell: (s) => s.letters,
    },
    shows.broadcasts && {
      key: "broadcasts",
      label: copy.columns.broadcasts,
      heading: heading("broadcasts", copy.columns.broadcasts),
      short: true,
      text: (s) => s.broadcasts,
      cell: (s) => s.broadcasts,
    },
    {
      key: "notes",
      label: copy.columns.notes,
      heading: heading("notes", copy.columns.notes),
      short: true,
      text: (s) => s.notes,
      cell: (s) => s.notes,
    },
    wrote && {
      key: "wrote",
      label: copy.columns.wrote,
      short: true,
      day: true,
      text: (s) => s.wroteAt ?? null,
      cell: (s) => s.wroteAt && <When at={s.wroteAt} show="day" />,
    },
    {
      key: "first",
      label: copy.columns.firstSeen,
      heading: heading("first", copy.columns.firstSeen),
      short: true,
      day: true,
      text: (s) => s.firstSeenAt,
      cell: (s) => s.firstSeenAt && <When at={s.firstSeenAt} show="day" />,
    },
    {
      key: "active",
      label: copy.columns.lastActive,
      heading: heading("active", copy.columns.lastActive),
      short: true,
      day: true,
      text: (s) => s.lastActiveAt,
      cell: (s) => s.lastActiveAt && <When at={s.lastActiveAt} show="day" />,
    },
  ];
  return columns.filter((column) => column !== false);
}

/**
 * Supporters as contact cards (lib/vcard.ts), for the list's filters: a
 * supporter's name; the addresses and numbers the Consent filter
 * finds, as the columns, none without it; where they are; and in the note
 * what they are to us, what we'd email them about, when we first and last
 * saw them, and how many events and letters, where the organisation has
 * those parts.
 */
export function supporterContact(search: Pick<SupportersSearch, "contact">, organisation: Organisation) {
  const states = contactStates(search);
  return (s: SupporterRow): Contact => contactCard(states, s, organisation);
}

/** A supporter's card, with the addresses and numbers the Consent filter finds (`states`), as the columns. */
function contactCard(states: ContactState[], s: SupporterRow, organisation: Organisation): Contact {
  const emails = contactsFound(states, "email", s);
  const shows = supporterShows(organisation);
  const lists = subscriptionWords(s.permissions, organisation.consent);
  const note = [
    supporterBadgeWords(s) && `${copy.columns.badges}: ${supporterBadgeWords(s)}`,
    lists && `${copy.columns.subscriptions}: ${lists}`,
    s.firstSeenAt && `${copy.columns.firstSeen}: ${staffDate(s.firstSeenAt, organisation)}`,
    s.lastActiveAt && `${copy.columns.lastActive}: ${staffDate(s.lastActiveAt, organisation)}`,
    shows.events && `${copy.columns.events}: ${s.events}`,
    shows.letters && `${copy.columns.letters}: ${s.letters}`,
  ].filter((line): line is string => Boolean(line));
  return {
    name: s.name,
    emails,
    phones: contactsFound(states, "phone", s),
    address: {
      locality: s.place?.name,
      postcode: s.postcode,
      country: regionOf(s, organisation),
    },
    note,
    url: `${PATH}/${s.id}`,
  };
}

/** The supporters found, in the list frame: a row each, their downloads and the way through the pages. */
export default function SupportersTable({
  page,
  search,
  actions,
  organisation,
}: {
  page: SupportersPage;
  search: SupportersSearch;
  /** Buttons for what can be done with everyone the filters find, before Download. */
  actions?: ReactNode;
  organisation: Organisation;
}) {
  const filters = supporterFiltersOf(search);
  return (
    <ListFrame
      count={copy.total(page.total)}
      total={page.total}
      page={Number(search.page) || 1}
      pages={page.pages}
      pageSize={SUPPORTERS_PAGE_SIZE}
      href={(n) => filtersPath(PATH, filters, pageParam(n))}
      download={(format) => filtersPath(`${PATH}/download`, filters, { format })}
      actions={actions}
      formats={["csv", "json", "vcf"]}
      columns={supporterColumns(search, organisation)}
      rows={page.supporters}
      rowKey={(s) => s.id}
      empty={copy.none}
      // Not while choosing who a broadcast goes to, whose Consent can't be cleared.
      clear={search.broadcast ? undefined : clearedPath(SUPPORTERS_LIST, search)}
    />
  );
}
