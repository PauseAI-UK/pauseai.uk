import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import type { ReactNode } from "react";
import { codeOf } from "@/lib/conferences/conference-code";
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
import { buttonClass } from "@/components/ui/Button";
import { filtersPath, pageParam, type Params } from "@/lib/list-params";
import { sortHref, type SortSpec } from "@/lib/staff-sort";
import { staffDate } from "@/lib/staff-time";
import { cornerActionClass } from "../ui/CornerActions";
import Watching, { type Watch } from "../notifications/Watching";
import Actions from "@/components/ui/Actions";
import Band, { BandFact } from "../ui/Band";
import DownloadMenu from "../ui/DownloadMenu";
import Counts from "../ui/Counts";
import { DevLink } from "../ui/Dev";
import details from "../ui/Details.module.css";
import Empty from "../ui/Empty";
import Grid, { Card } from "../ui/Grid";
import ListFrame, { ListTitle, type ListColumn } from "../ui/ListFrame";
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
 * how many are going to each event, how many have their bed `approved`,
 * and how many `beds` each night needs.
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
  approved: number,
  path: string,
  id: number,
  current: SortSpec<SignupSort>,
  fixtures: boolean,
  organisation: Organisation,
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
          <StaffLink href={staffHref.supporter(signup.supporter)}>{signup.name}</StaffLink>
        ),
    },
    ...signupEventColumns<ConferenceSignup>(events, organisation),
    {
      key: "bed",
      label: copy.signups.bed,
      short: true,
      // No words over the column of marks, as the group's heading over it says what they're of.
      heading: <th key="bed" aria-label={copy.signups.bed} />,
      group: copy.signups.bed,
      groupHeading: <GroupHeading of="accommodation" />,
      total: copy.signups.approved(approved),
      cell: (signup) => <BedMark bed={signup.bed} />,
    },
    {
      key: "nights",
      label: copy.signups.nights,
      heading: <NightsHeading organisation={organisation} key="nights" offers={offers} />,
      group: copy.signups.bed,
      total: <NightsTotal offers={offers} beds={beds} />,
      short: true,
      cell: (signup) => (
        <SignupNights organisation={organisation} bed={signup.bed} nights={signup.nights} offers={offers} />
      ),
    },
    {
      key: "at",
      label: copy.signups.at,
      heading: sorts("at", copy.signups.at),
      short: true,
      cell: (signup) => staffDate(signup.at, organisation),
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
 * (conferencePath), in a new tab, for a conference the code has one for
 * (codeOf), and no link for one it hasn't; at its right how its sign-ups
 * stand (`counts`): how many there are, how many people wait for staff to
 * decide a place (`placesWaiting`) and how many wait for a bed, each
 * leading to the review; and at
 * its top right who's watching it and the way to its form, as a campaign's
 * page has them.
 */
export function ConferenceBand({
  conference,
  placesWaiting,
  counts,
  watch,
  organisation,
}: {
  conference: ConferencePage;
  /** How many people wait for a place at one of its events. */
  placesWaiting: number;
  /** How its sign-ups stand. */
  counts: SignupCounts;
  /** Who's watching, at its top right, then Edit, one group of buttons (Watching). */
  watch?: Watch;
  organisation: Organisation;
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
                href: reviewHref(conference.id),
              },
              {
                key: "beds",
                n: counts.beds,
                label: copy.counts.beds,
                tone: "blue",
                href: reviewHref(conference.id),
              },
            ]}
          />
        )
      }
    >
      <BandFact label={copy.when}>
        {events.length > 0 && daysSpanned(events[0].startAt, events[events.length - 1].startAt, organisation)}
      </BandFact>
      <BandFact label={copy.events}>{events.length}</BandFact>
      <BandFact label={copy.nights}>
        {nights.length > 0 ? copy.nightsOffered(nights.length, nightDays(nights, organisation)) : copy.noNights}
      </BandFact>
      <BandFact label={copy.publicPage}>
        {codeOf(conference.slug) ? (
          <ExternalLink href={conferencePath(conference)}>{copy.seePublicPage}</ExternalLink>
        ) : (
          copy.noPublicPage
        )}
      </BandFact>
    </Band>
  );
}

/**
 * A conference's page under its band (ConferenceBand): a card of its
 * `signups`, everyone signed up by its
 * form or on Luma, a page of them at a time, newest first unless sorted, as
 * every staff list is framed, its events their columns; at the card's top
 * right, Download, every sign-up as a spreadsheet for booking beds, and
 * `broadcast`, the button to email everyone going to any of them; or
 * that it has no events yet.
 */
export default function ConferenceView({
  conference,
  signups,
  broadcast,
  fixtures = false,
  organisation,
}: {
  conference: ConferencePage;
  /** A page of its sign-ups. */
  signups: SignupsPage;
  broadcast: ReactNode;
  /** Whether this is a fixture build, whose sign-ups link to each approved bed's nights form. */
  fixtures?: boolean;
  organisation: Organisation;
}) {
  const { events } = conference;
  const path = conferenceHref(conference.id);
  // What the sign-ups' other pages keep of the URL: the sort, where it isn't the list's own.
  const own = signups.sort.key === "at" && signups.sort.dir === SIGNUP_SORTS.at;
  const sorted: Params = own ? {} : { sort: signups.sort.key, dir: signups.sort.dir };
  return (
    <Grid>
      {events.length === 0 && (
        <Card span={6} title={copy.signups.title} id="conference-signups">
          <Empty>{copy.noEvents}</Empty>
        </Card>
      )}
      {events.length > 0 && (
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
              signups.approved,
              path,
              conference.id,
              signups.sort,
              fixtures,
              organisation,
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
