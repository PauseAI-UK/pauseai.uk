import type { ReactNode } from "react";
import { daysSpanned, nightRanges } from "@/lib/conferences/conferences";
import type { ConferenceEvent, ConferencePage } from "@/lib/conferences/records.server";
import type { WaitingPerson } from "@/lib/conferences/waiting";
import {
  SIGNUP_SORTS,
  type ConferenceSignup,
  type SignupCounts,
  type SignupSort,
  type SignupsPage,
} from "@/lib/conferences/signups";
import { ownerNeeded } from "@/lib/events/list";
import { filtersPath, pageParam, type Params } from "@/lib/list-params";
import { sortHref, type SortSpec } from "@/lib/staff-sort";
import { staffDate, staffTime } from "@/lib/staff-time";
import Watching, { cornerActionClass, type Watch } from "../email/Watching";
import { EventName, Tags, Venue } from "../events/EventsTable";
import { Muted } from "@/components/ui/Text";
import Band, { BandFact } from "../ui/Band";
import Counts from "../ui/Counts";
import details from "../ui/Details.module.css";
import Empty from "../ui/Empty";
import Grid, { Card } from "../ui/Grid";
import ListFrame, { ListTable, type ListColumn } from "../ui/ListFrame";
import SortHeading from "../ui/SortHeading";
import StaffLink from "../ui/StaffLink";
import { eventsCopy } from "../events/copy";
import { conferenceHref } from "./ConferencesList";
import { conferencesCopy } from "./copy";
import { BedTag, signupEventColumns, SignupNights } from "./SupporterSignups";
import WaitingList, { type DecidePlace } from "./WaitingList";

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
 * page; a column for each of its events, headed by when it starts, with
 * where they stand for it (signupEventColumns); whether they asked for a
 * bed, and where that stands; the nights they chose, or that they haven't
 * yet, once the bed is approved; and when they signed up. Who and when are
 * headings that sort the list by them (SIGNUP_SORTS), from its `path`,
 * each with an arrow while it's `current`.
 */
function signupColumns(
  events: ConferenceEvent[],
  path: string,
  current: SortSpec<SignupSort>,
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
    {
      key: "at",
      label: copy.signups.at,
      heading: sorts("at", copy.signups.at),
      short: true,
      cell: (signup) => staffDate(signup.at),
    },
  ];
}

/**
 * A conference's page: the band, with the days its events span, how many
 * it has and the nights it offers beds for, at its right how its sign-ups
 * stand (`counts`): how many there are, and how many wait for staff to
 * decide a place or a bed; and at its top right who's watching it and the
 * way to its form, as a campaign's page has them; then a card of its events, each as the events
 * list has it at `now`, with `broadcast` at its title's right, the button
 * to email everyone going to any of them, for staff who see supporters
 * (`people`); and for them a card of those `waiting` for staff to decide
 * a place or a bed, with what `decide` sends to approve or decline a
 * place, and a card of its `signups`, everyone who has sent
 * its form, a page of them at a time, newest first unless sorted, as every
 * staff list is framed.
 */
export default function ConferenceView({
  conference,
  now,
  people,
  signups,
  waiting,
  decide,
  counts,
  watch,
  broadcast,
}: {
  conference: ConferencePage;
  now: Date;
  /** Whether the staff member sees supporters, and so the button to email them. */
  people: boolean;
  /** A page of its sign-ups, for staff who see supporters; null for those who don't. */
  signups: SignupsPage | null;
  /** Who waits for staff to decide something, for staff who see supporters; null for those who don't. */
  waiting: WaitingPerson[] | null;
  decide: DecidePlace;
  /** How its sign-ups stand, for the band. */
  counts: SignupCounts;
  /** Who's watching, at its top right, then Edit, one line of words (Watching). */
  watch?: Watch;
  broadcast: ReactNode;
}) {
  const { events, nights } = conference;
  const path = conferenceHref(conference.slug);
  // What the sign-ups' other pages keep of the URL: the sort, where it isn't the list's own.
  const own = signups?.sort.key === "at" && signups.sort.dir === SIGNUP_SORTS.at;
  const sorted: Params = signups && !own ? { sort: signups.sort.key, dir: signups.sort.dir } : {};
  return (
    <>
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
                { key: "places", n: counts.places, label: copy.counts.places, tone: "blue" },
                { key: "beds", n: counts.beds, label: copy.counts.beds, tone: "blue" },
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
            <ListTable columns={eventColumns(now)} rows={events} rowKey={(event) => event.id} />
          ) : (
            <Empty>{copy.noEvents}</Empty>
          )}
        </Card>
        {waiting && (
          <Card span={6} title={copy.waiting.title} id="conference-waiting">
            <WaitingList slug={conference.slug} people={waiting} decide={decide} />
          </Card>
        )}
        {signups && (
          <Card span={6} title={copy.signups.title} id="conference-signups">
            <ListFrame
              count={copy.signups.count(signups.total)}
              total={signups.total}
              page={signups.page}
              pages={signups.pages}
              pageSize={signups.pageSize}
              href={(n) => filtersPath(path, { ...sorted, ...pageParam(n) })}
              columns={signupColumns(events, path, signups.sort)}
              rows={signups.signups}
              rowKey={(signup) => signup.id}
              empty={copy.signups.none}
            />
          </Card>
        )}
      </Grid>
    </>
  );
}
