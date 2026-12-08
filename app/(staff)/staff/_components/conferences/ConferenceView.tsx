import type { ReactNode } from "react";
import { conferencePath, daysSpanned, nightDays } from "@/lib/conferences/conferences";
import type { ConferenceEvent, ConferencePage } from "@/lib/conferences/records.server";
import {
  SIGNUP_SORTS,
  type ConferenceSignup,
  type SignupCounts,
  type SignupSort,
  type SignupsPage,
} from "@/lib/conferences/signups";
import { reviewHref } from "@/lib/conferences/waiting";
import { ownerNeeded } from "@/lib/events/list";
import { buttonClass } from "@/components/ui/Button";
import { filtersPath, pageParam, type Params } from "@/lib/list-params";
import { sortHref, type SortSpec } from "@/lib/staff-sort";
import { staffDate, staffTime } from "@/lib/staff-time";
import { cornerActionClass } from "../ui/CornerActions";
import Watching, { type Watch } from "../email/Watching";
import { EventName, Tags, Venue } from "../events/EventsTable";
import { Muted } from "@/components/ui/Text";
import Actions from "@/components/ui/Actions";
import Band, { BandFact } from "../ui/Band";
import DownloadMenu from "../ui/DownloadMenu";
import Counts from "../ui/Counts";
import { DevLink } from "../ui/Dev";
import details from "../ui/Details.module.css";
import Empty from "../ui/Empty";
import Grid, { Card } from "../ui/Grid";
import ListFrame, { ListTable, ListTitle, type ListColumn } from "../ui/ListFrame";
import SortHeading from "../ui/SortHeading";
import ExternalLink from "../ui/ExternalLink";
import StaffLink from "../ui/StaffLink";
import { eventsCopy } from "../events/copy";
import { conferenceHref } from "./ConferencesList";
import { conferencesCopy } from "./copy";
import {
  BedMark,
  GroupHeading,
  NightsHeading,
  NightsTotal,
  signupEventColumns,
  SignupNights,
} from "./SupporterSignups";

const copy = conferencesCopy.conference;
const words = eventsCopy.events.columns;

/**
 * A conference's events' columns, as the events list has them: when each
 * starts, its name, leading to its page, its venue and tags, how many are
 * going, and how many wait for a host's approval, a dash for an event that
 * needs none.
 */
function eventColumns(now: Date): ListColumn<ConferenceEvent>[] {
  return [
    { key: "when", label: words.when, short: true, cell: (event) => staffTime(event.startAt) },
    { key: "name", label: words.name, words: "name", cell: (event) => <EventName event={event} /> },
    { key: "venue", label: words.venue, cell: (event) => <Venue event={event} /> },
    {
      key: "tags",
      label: words.tags,
      short: true,
      cell: (event) => <Tags tags={event.tags} needed={ownerNeeded(event, now)} />,
    },
    { key: "going", label: words.going, short: true, cell: (event) => event.going },
    {
      key: "pending",
      label: eventsCopy.event.statuses.pending_approval,
      short: true,
      // An event anyone may register for has nobody to wait: a dash, unless some wait from when it did need approval.
      cell: (event) => (event.requireApproval || event.pending > 0 ? event.pending : <Muted>–</Muted>),
    },
  ];
}

/**
 * A conference's sign-ups' columns: who, leading to their supporter's
 * page where the site has linked them to one; a column for each of its
 * events, headed by when it starts, leading to it, with where they stand
 * for it as a mark (signupEventColumns); then, grouped as accommodation,
 * whether they asked for a bed, and where that stands, as a mark; and the
 * nights they chose, as a strip of the nights the conference `offers`,
 * under a heading of those nights, or that they haven't yet, once the bed
 * is approved; and when they signed up. Under the headings, totals of
 * every sign-up, not just the page shown, as the count over the table is:
 * how many are going to each event, and how many `beds` each night needs.
 * Who and when are
 * headings that sort the list by them (SIGNUP_SORTS), from its `path`,
 * each with an arrow while it's `current`; for one waiting for a place
 * or a bed, Decide, to them on conference `id`'s review; and in a
 * fixture build (`fixtures`), for an approved bed, a link to its nights
 * form, as the email approving it carries (DevLink).
 */
function signupColumns(
  events: ConferenceEvent[],
  offers: readonly string[],
  beds: Record<string, number>,
  path: string,
  id: number,
  current: SortSpec<SignupSort>,
  fixtures: boolean,
): ListColumn<ConferenceSignup>[] {
  const sorts = (key: SignupSort, label: string) => (
    <SortHeading key={key} sortKey={key} current={current} href={sortHref(path, {}, SIGNUP_SORTS, current, key)}>
      {label}
    </SortHeading>
  );
  return [
    {
      key: "name",
      label: eventsCopy.event.columns.name,
      heading: sorts("name", eventsCopy.event.columns.name),
      words: "name",
      cell: (signup) =>
        signup.supporter === null ? (
          signup.name
        ) : (
          <StaffLink href={`/staff/supporters/people/${signup.supporter}`}>{signup.name}</StaffLink>
        ),
    },
    ...signupEventColumns<ConferenceSignup>(events),
    {
      key: "bed",
      label: copy.signups.bed,
      short: true,
      // No words over the column of marks, as the group's heading over it says what they're of.
      heading: <th key="bed" aria-label={copy.signups.bed} />,
      group: copy.signups.bed,
      groupHeading: <GroupHeading of="accommodation" />,
      cell: (signup) => <BedMark bed={signup.bed} />,
    },
    {
      key: "nights",
      label: copy.signups.nights,
      heading: <NightsHeading key="nights" offers={offers} />,
      group: copy.signups.bed,
      total: <NightsTotal offers={offers} beds={beds} />,
      short: true,
      cell: (signup) => <SignupNights bed={signup.bed} nights={signup.nights} offers={offers} />,
    },
    {
      key: "at",
      label: copy.signups.at,
      heading: sorts("at", copy.signups.at),
      short: true,
      cell: (signup) => staffDate(signup.at),
    },
    {
      key: "review",
      label: copy.signups.approval,
      short: true,
      cell: (signup) =>
        (waitsForPlace(signup) || signup.bed === "waiting") && (
          <StaffLink className={REVIEW_BUTTON} href={reviewHref(id, signup.key)}>
            {copy.signups.review}
          </StaffLink>
        ),
    },
    ...(fixtures
      ? [
          {
            key: "dev",
            label: copy.signups.dev,
            short: true,
            cell: (signup: ConferenceSignup) =>
              signup.bed === "approved" && (
                <DevLink href={`${DEV_NIGHTS}?signup=${signup.signup}`}>{copy.signups.devNights}</DevLink>
              ),
          },
        ]
      : []),
  ];
}

/** Where a dev link to a sign-up's nights form goes, for a fresh link (app/(staff)/staff/api/dev-nights). */
const DEV_NIGHTS = "/staff/api/dev-nights";

/** The look of a sign-up's Review: a small button. */
const REVIEW_BUTTON = buttonClass({ variant: "ghost", size: "small", fit: true });

/** Whether a sign-up waits for a place at one of its conference's events, as Luma has them or the form asked. */
const waitsForPlace = (signup: ConferenceSignup) =>
  Object.values(signup.events).some(({ status }) => status === "pending_approval" || status === "pending");

/**
 * A conference's band, its page's head: the days its events span, how many
 * it has, the nights it offers beds for and a link to its public page
 * (conferencePath), in a new tab, as one may not be built yet; at its right how its sign-ups
 * stand (`counts`): how many there are, how many people wait for staff to
 * decide a place (`placesWaiting`) and how many wait for a bed, each
 * leading staff who see supporters (`people`) to the review; and at
 * its top right who's watching it and the way to its form, as a campaign's
 * page has them.
 */
export function ConferenceBand({
  conference,
  people,
  placesWaiting,
  counts,
  watch,
}: {
  conference: ConferencePage;
  /** Whether the staff member sees supporters, and so the review of places. */
  people: boolean;
  /** How many people wait for a place at one of its events. */
  placesWaiting: number;
  /** How its sign-ups stand. */
  counts: SignupCounts;
  /** Who's watching, at its top right, then Edit, one group of buttons (Watching). */
  watch?: Watch;
}) {
  const { events, nights } = conference;
  const path = conferenceHref(conference.id);
  return (
    <Band
      className={details.band}
      title={conference.name}
      corner={
        <Watching watch={watch}>
          <StaffLink className={cornerActionClass} href={`${path}/edit`}>
            {copy.edit}
          </StaffLink>
        </Watching>
      }
      aside={
        events.length > 0 && (
          <Counts
            counts={[
              { key: "signedUp", n: counts.signedUp, label: copy.counts.signedUp, tone: "green" },
              {
                key: "places",
                n: placesWaiting,
                label: copy.counts.places,
                tone: "blue",
                ...(people && { href: reviewHref(conference.id) }),
              },
              {
                key: "beds",
                n: counts.beds,
                label: copy.counts.beds,
                tone: "blue",
                ...(people && { href: reviewHref(conference.id) }),
              },
            ]}
          />
        )
      }
    >
      <BandFact label={copy.when}>
        {events.length > 0 && daysSpanned(events[0].startAt, events[events.length - 1].startAt)}
      </BandFact>
      <BandFact label={copy.events}>{events.length}</BandFact>
      <BandFact label={copy.nights}>
        {nights.length > 0 ? copy.nightsOffered(nights.length, nightDays(nights)) : copy.noNights}
      </BandFact>
      <BandFact label={copy.publicPage}>
        <ExternalLink href={conferencePath(conference)}>{copy.seePublicPage}</ExternalLink>
      </BandFact>
    </Band>
  );
}

/**
 * A conference's page under its band (ConferenceBand): for staff who see
 * supporters (`people`), a card of its `signups`, everyone signed up by its
 * form or on Luma, a page of them at a time, newest first unless sorted, as
 * every staff list is framed, its events their columns; at the card's top
 * right, Download, every sign-up as a spreadsheet for booking beds, and
 * `broadcast`, the button to email everyone going to any of them; or
 * that it has no events yet. Staff who don't see supporters get a card of
 * its events, each as the events list has it at `now`.
 */
export default function ConferenceView({
  conference,
  now,
  signups,
  broadcast,
  fixtures = false,
}: {
  conference: ConferencePage;
  now: Date;
  /** A page of its sign-ups, for staff who see supporters; null for those who don't. */
  signups: SignupsPage | null;
  broadcast: ReactNode;
  /** Whether this is a fixture build, whose sign-ups link to each approved bed's nights form. */
  fixtures?: boolean;
}) {
  const { events } = conference;
  const path = conferenceHref(conference.id);
  // What the sign-ups' other pages keep of the URL: the sort, where it isn't the list's own.
  const own = signups?.sort.key === "at" && signups.sort.dir === SIGNUP_SORTS.at;
  const sorted: Params = signups && !own ? { sort: signups.sort.key, dir: signups.sort.dir } : {};
  return (
    <Grid>
      {!signups && (
        <Card span={6} title={copy.eventsTitle} id="conference-events">
          {events.length > 0 ? (
            <ListTable columns={eventColumns(now)} rows={events} rowKey={(event) => event.id} />
          ) : (
            <Empty>{copy.noEvents}</Empty>
          )}
        </Card>
      )}
      {signups && events.length === 0 && (
        <Card span={6} title={copy.signups.title} id="conference-signups">
          <Empty>{copy.noEvents}</Empty>
        </Card>
      )}
      {signups && events.length > 0 && (
        <Card
          span={6}
          title={
            <ListTitle
              title={copy.signups.titled(signups.total)}
              page={signups.page}
              pages={signups.pages}
              pageSize={signups.pageSize}
              shown={signups.signups.length}
            />
          }
          id="conference-signups"
          action={
            <Actions>
              <DownloadMenu download={(format) => `${path}/download?format=${format}`} />
              {broadcast}
            </Actions>
          }
        >
          <ListFrame
            total={signups.total}
            page={signups.page}
            pages={signups.pages}
            pageSize={signups.pageSize}
            href={(n) => filtersPath(path, { ...sorted, ...pageParam(n) })}
            columns={signupColumns(
              events,
              conference.nights,
              signups.beds,
              path,
              conference.id,
              signups.sort,
              fixtures,
            )}
            rows={signups.signups}
            rowKey={(signup) => signup.key}
            align="middle"
            empty={copy.signups.none}
          />
        </Card>
      )}
    </Grid>
  );
}
