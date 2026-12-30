import { postalCodeNameOf, regionsOf, type Organisation } from "@/lib/organisations";
import type { ReactNode } from "react";
import StaffLink from "../ui/StaffLink";
import { Muted } from "@/components/ui/Text";
import { phoneWords } from "@/lib/phone";
import Tag from "@/components/ui/Tag";
import { postalCodeWords } from "@/lib/postal-codes";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { staffDate, staffDateSpan, staffTime } from "@/lib/staff-time";
import { countryMap } from "@/lib/supporters/country-map";
import { marchOfEvent } from "@/lib/marches";
import { formOf } from "@/lib/supporters/forms";
import { SIGNUP_KIND, SIGNUP_KINDS } from "@/lib/supporters/signup-csv";
import { dayOnly, eventsCounted, eventsOf, registrationStatus, supporterShows } from "@/lib/supporters/supporters";
import type {
  SupporterActivity,
  SupporterDetails as Details,
  SupporterLetter,
  SupporterSource,
} from "@/lib/supporters/supporters";
import type { OptOutList } from "@/lib/supporters/opt-out-lists";
import { isNumber } from "@/lib/supporters/settings-view";
import CampaignName from "../CampaignName";
import { eventHref } from "@/lib/staff-sections";
import ExternalLink from "../ui/ExternalLink";
import PermissionTiles from "./PermissionTiles";
import SupporterBadges, { supporterBadgeWords } from "./SupporterBadges";
import Band, { BandFact } from "../ui/Band";
import Counts from "../ui/Counts";
import Empty from "../ui/Empty";
import Grid, { Card, Column } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import styles from "../ui/Details.module.css";
import TestTag from "../ui/TestTag";
import { statusOf } from "../letters/LetterStatus";
import { supportersCopy } from "./copy";
import { StaffSentence } from "../ui/StaffMember";

const copy = supportersCopy.supporters;

/** One thing we hold about them, a row of Everything we hold: what it is, its value, where it came from, and when. */
type Held = { key: string; what: string; value: ReactNode; from: string; at: Date | null };

/**
 * Everything we hold about a supporter, as Everything we hold's rows:
 * every value each source record gave, as it gave it, a kind at a
 * time, oldest first; a number no topic lets us use marked, the rest of
 * the addresses and numbers links.
 */
function held(supporter: Details, usable: Set<string>, { country }: Organisation): Held[] {
  const d = copy.detail;
  const from = (source: SupporterSource) => copy.sources[source];
  // A value with no time first.
  const byTime = (a: { at: Date | null }, b: { at: Date | null }) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0);
  const identities = [...supporter.identities].sort((a, b) => byTime({ at: a.seenAt }, { at: b.seenAt }));
  const names = identities
    .filter((i) => i.name)
    .map((i, n) => ({ key: `name-${n}`, what: d.held.name, value: i.name, from: from(i.source), at: i.seenAt }));
  const emails = identities.flatMap((i, n) =>
    i.email === null
      ? []
      : [
          {
            key: `email-${n}`,
            what: d.emails,
            value: <a href={`mailto:${i.email}`}>{i.email}</a>,
            from: from(i.source),
            at: i.seenAt,
          },
        ],
  );
  const contacts = [...supporter.contacts].sort(byTime);
  const each = (what: string, value: (c: (typeof contacts)[number]) => ReactNode | null) =>
    contacts.flatMap((c, n) => {
      const shown = value(c);
      return shown === null ? [] : [{ key: `${what}-${n}`, what, value: shown, from: from(c.source), at: c.at }];
    });
  return [
    ...names,
    ...emails,
    ...each(d.phone, (c) =>
      c.phone === null ? null : usable.has(c.phone) ? (
        <a href={`tel:${c.phone}`}>{phoneWords(c.phone, country)}</a>
      ) : (
        <>
          {phoneWords(c.phone, country)} <Tag>{d.unusable}</Tag>
        </>
      ),
    ),
    ...each(d.postcode, (c) => (c.postcode === null ? null : postalCodeWords(c.postcode, country))),
    ...each(d.addressFirstLine, (c) => c.addressFirstLine),
    ...each(d.city, (c) => c.city),
    ...each(d.held.point, (c) =>
      c.latitude === null || c.longitude === null ? null : (
        <code>
          {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}
        </code>
      ),
    ),
  ];
}

/** Everything we hold's columns: when, what it is, its value, and where it came from. */
const heldColumns = (organisation: Organisation): ListColumn<Held>[] => [
  { key: "at", label: copy.detail.held.columns.when, short: true, cell: (h) => h.at && staffDate(h.at, organisation) },
  { key: "what", label: copy.detail.held.columns.what, short: true, cell: (h) => h.what },
  { key: "value", label: copy.detail.held.columns.value, cell: (h) => h.value },
  { key: "from", label: copy.detail.held.columns.from, cell: (h) => h.from },
];

/**
 * What an opt-out in the history was from, or a return to, in words, by the
 * channel of the line's address or number (supportersCopy.optOutLists). Its
 * title is the opt-out's list, which the table's CHECK holds to one.
 */
function optedOutOf(item: SupporterActivity): string {
  return supportersCopy.optOutLists[item.title as OptOutList][isNumber(item.detail!) ? "phone" : "email"];
}

/**
 * An event they registered for or hosted, by name: leading to its staff
 * page, or for one the Luma import no longer copies, its page on Luma.
 */
function EventLink({ item }: { item: SupporterActivity }) {
  if (item.eventId) return <StaffLink href={eventHref(item.eventId)}>{item.title}</StaffLink>;
  return item.href ? <ExternalLink href={item.href}>{item.title}</ExternalLink> : item.title;
}

/** What an activity was about: the event, the MP and campaign, the form, or the list. */
function Subject({ item }: { item: SupporterActivity }) {
  if (item.kind === "luma-registered" || item.kind === "luma-hosted") {
    const status = copy.detail.statuses[item.detail ?? ""];
    return (
      <>
        <EventLink item={item} />
        {status && <Muted> · {status}</Muted>}
      </>
    );
  }
  if (item.kind === "letter" || item.kind === "letter-replied") {
    // The MP, linked to their page; the campaign, linked to its public page while it's still one; then a letter's
    return (
      <>
        {item.href ? <StaffLink href={item.href}>{item.detail}</StaffLink> : item.detail}
        <Muted>
          {item.title && (
            <>
              {` ${copy.detail.about} `}
              <CampaignName slug={item.title} title={item.campaignTitle} />
            </>
          )}
          {item.status && (
            <>
              {" · "}
              {statusOf(item.status)}
            </>
          )}
          {item.letterId && (
            <>
              {" · "}
              <StaffLink href={`/staff/supporters/campaigns/letters/${item.letterId}`}>
                {staffVocabulary.theLetter}
              </StaffLink>
            </>
          )}
        </Muted>
      </>
    );
  }
  if (item.kind === "opted-out" || item.kind === "resubscribed") {
    // One staff recorded says who, and how the person told them, or that it was from their reply.
    // Their reply, linked to its thread where there's one.
    const reply = item.thread ? (
      <StaffLink href={item.thread}>{copy.detail.theirReply}</StaffLink>
    ) : (
      copy.detail.theirReply
    );
    return (
      <>
        {optedOutOf(item)}
        {item.detail && <Muted> · {item.detail}</Muted>}
        {item.recordedBy && (
          <Muted>
            {" · "}
            {item.how ? (
              <StaffSentence words={(who) => copy.detail.toldStaff(who, item.how!)} email={item.recordedBy} />
            ) : (
              <>
                <StaffSentence words={copy.detail.fromReply} email={item.recordedBy} />
                {reply}
              </>
            )}
          </Muted>
        )}
        {/* One from an email but no reply, such as its unsubscribe link: the email it came from. */}
        {item.thread && !item.recordedBy && (
          <Muted>
            {" · "}
            <StaffLink href={item.thread}>{copy.detail.theEmail}</StaffLink>
          </Muted>
        )}
      </>
    );
  }
  if (item.kind === "form-entry") {
    // The form, then the link they came by and what Luma said for each event, where there's either.
    // Each event has a line of its own once the import copies their registration, so it isn't named here. A
    // march's city is, as the marches in one country can share a form, whose name doesn't say which it was.
    // An uploaded entry's detail is its upload's note, in staff's own words.
    const form = formOf(item.title);
    const uploaded = SIGNUP_KINDS.some((kind) => SIGNUP_KIND[kind].form === item.title);
    const detail = item.detail && (uploaded ? item.detail : copy.detail.cameFrom(item.detail));
    const lumaSaid = (item.luma ?? []).map(({ eventId, status }) => {
      const march = form?.march && marchOfEvent(eventId);
      return march ? copy.detail.lumaFor(copy.detail.luma[status], march.city) : copy.detail.luma[status];
    });
    const said = [detail, ...lumaSaid].filter(Boolean).join(" · ");
    return (
      <>
        {form?.name ?? item.title}
        {said && <Muted> · {said}</Muted>}
      </>
    );
  }
  if (item.kind === "whatsapp-joined") {
    // The group's name, as staff typed it, linked to the upload, which every WhatsApp entry has.
    return <StaffLink href={item.href!}>{item.detail}</StaffLink>;
  }
  if (item.kind === "member-joined") {
    // What they chose on the join form, if it says anything.
    const intent = copy.detail.intents[item.title ?? ""];
    return intent ? <Muted>{intent}</Muted> : null;
  }
  return null;
}

/** When we've known them (staffDateSpan), and the source they first came by. */
function Active({
  first,
  last,
  source,
  organisation,
}: {
  first: Date | null;
  last: Date | null;
  source?: SupporterSource;
  organisation: Organisation;
}) {
  const span = staffDateSpan(first, last, organisation);
  if (!span) return null;
  return (
    <BandFact label={copy.detail.active} detail={source && copy.detail.firstCame[source]}>
      {span}
    </BandFact>
  );
}

/**
 * Where they are on a map of the organisation's country, drawn as a line,
 * with a dot at the place; nothing for a place off it, or none.
 */
function PlaceMap({
  latitude,
  longitude,
  organisation,
}: {
  latitude?: number | null;
  longitude?: number | null;
  organisation: Organisation;
}) {
  const map = countryMap(organisation.country);
  const point = latitude != null && longitude != null ? map.point(latitude, longitude) : undefined;
  if (!point) return null;
  return (
    <svg className={styles.map} viewBox={`0 0 ${map.width} ${map.height}`} aria-hidden="true">
      <path d={map.outline} />
      <circle cx={point.x} cy={point.y} r="2.2" />
    </svg>
  );
}

/** How many of each thing a supporter's page has a table or card of. */
type Counted = { events: number; letters: number; broadcasts: number; notes: number };

/**
 * The band at the top of their page: where they are on a map; their name;
 * then where they are and what it's from, their MP, when they were active
 * and how they first came, and their activities as the list's lozenges, each
 * when known; and how many events they
 * registered for, letters they wrote, broadcasts they were sent and notes
 * staff wrote, the tables and cards of which are below, only those there
 * are any of.
 */
function SupporterBand({
  supporter,
  counted,
  organisation,
}: {
  supporter: Details;
  counted: Counted;
  organisation: Organisation;
}) {
  const { summary, mp, identities } = supporter;
  const { place } = summary;
  const first = identities[0];
  const counts = [
    { key: "events", n: counted.events, label: copy.detail.eventsCounted(counted.events) },
    { key: "letters", n: counted.letters, label: copy.detail.lettersCounted(counted.letters) },
    { key: "broadcasts", n: counted.broadcasts, label: copy.detail.broadcastsCounted(counted.broadcasts) },
    { key: "notes", n: counted.notes, label: copy.detail.notesCounted(counted.notes) },
  ].filter((count) => count.n > 0);
  return (
    <Band
      className={styles.band}
      title={summary.name ?? copy.noName}
      lead={place && <PlaceMap latitude={place.latitude} longitude={place.longitude} organisation={organisation} />}
      aside={counts.length > 0 && <Counts counts={counts} />}
    >
      {place?.name && (
        <BandFact
          label={copy.detail.place}
          detail={copy.detail.placeFrom[place.basis](place.given, postalCodeNameOf(organisation).one)}
        >
          {[place.name, regionsOf(organisation).names[place.region ?? ""]].filter(Boolean).join(", ")}
        </BandFact>
      )}
      {mp && (
        <BandFact label={copy.detail.theirMp} detail={[mp.constituency, mp.party].filter(Boolean).join(" · ")}>
          <StaffLink href={`/staff/politicians/people/${mp.id}`}>{mp.name}</StaffLink>
        </BandFact>
      )}
      <Active
        organisation={organisation}
        first={summary.firstSeenAt}
        last={summary.lastActiveAt}
        source={first?.source}
      />
      {supporterBadgeWords(summary) && (
        <BandFact label={copy.columns.badges} level>
          <SupporterBadges supporter={summary} large />
        </BandFact>
      )}
    </Band>
  );
}

/**
 * The events they registered for or hosted (eventsByDate): when they
 * registered or became host, their part in it, the registration's status
 * or that they host it, which event, and when it is.
 */
const eventColumns = (organisation: Organisation): ListColumn<SupporterActivity>[] => [
  { key: "at", label: copy.detail.columns.joined, short: true, cell: (a) => staffDate(a.at, organisation) },
  {
    key: "status",
    label: copy.detail.columns.status,
    short: true,
    cell: (a) => (a.kind === "luma-hosted" ? copy.detail.host : registrationStatus(a.detail)),
  },
  {
    key: "event",
    label: copy.detail.columns.event,
    cell: (a) => <EventLink item={a} />,
  },
  {
    key: "eventAt",
    label: copy.detail.columns.eventDate,
    short: true,
    cell: (a) => (a.eventAt ? staffDate(a.eventAt, organisation) : <Muted>–</Muted>),
  },
];

/** Their events, the latest to start first; one whose start isn't known last. */
function eventsByDate(activity: SupporterActivity[]): SupporterActivity[] {
  const start = (a: SupporterActivity) => (a.eventAt ? a.eventAt.getTime() : -Infinity);
  return eventsOf(activity).toSorted((a, b) => start(b) - start(a));
}

/** Their letters, newest first: how each stands, a link to its page, when it was sent, to whom, and in which campaign. */
const letterColumns = (organisation: Organisation): ListColumn<SupporterLetter>[] => [
  {
    key: "letter",
    label: copy.detail.columns.letter,
    short: true,
    cell: (l) => (
      <>
        {statusOf(l.status)} ·{" "}
        <StaffLink href={`/staff/supporters/campaigns/letters/${l.id}`}>
          {l.replies ? staffVocabulary.letterAndReplies(l.replies) : staffVocabulary.theLetter}
        </StaffLink>
      </>
    ),
  },
  {
    key: "sent",
    label: copy.detail.columns.sent,
    short: true,
    cell: (l) => (l.sentAt ? staffDate(l.sentAt, organisation) : <Muted>–</Muted>),
  },
  {
    key: "to",
    label: copy.detail.columns.to,
    cell: (l) => (
      <>
        <StaffLink href={`/staff/politicians/people/${l.politicianId}`}>{l.mpName}</StaffLink>
        <TestTag isTest={l.isTest} />
      </>
    ),
  },
  {
    key: "campaign",
    label: copy.detail.columns.campaign,
    cell: (l) => <CampaignName slug={l.campaign} title={l.campaignTitle} />,
  },
];

/**
 * A supporter's page, laid out like a politician's: the band of what we've
 * worked out about them, with their name; then what they did, a card each,
 * the first two only where the organisation has events and letters to MPs
 * (supporterShows()):
 * the events they registered for, but for a conference's that `signups` has (`signupEvents`), `signups`, their
 * letters, `messages` and `oneOffs`;
 * and beside those, the card of whether we'd contact them, a row per topic,
 * over `notes`; then a
 * quiet foot, each row folded: everything they did, newest first, and
 * everything we hold, `erase` (the button to erase them) at its end.
 */
export default function SupporterDetails({
  supporter,
  erase,
  signups,
  signupEvents = [],
  messages,
  notes,
  sentAndNoted = { broadcasts: 0, notes: 0 },
  oneOffs,
  optOut,
  organisation,
}: {
  supporter: Details;
  erase?: ReactNode;
  /** The cards of their sign-ups to conferences (SupporterSignups) and the open letters they signed (SupporterSignatures), under their events. */
  signups?: ReactNode;
  /** The links of the events that card says they registered for, which the events' card leaves to it. */
  signupEvents?: string[];
  /** The card of the messages they were sent (SupporterBroadcasts), under their letters. */
  messages?: ReactNode;
  /** The notes card (Notes), under whether we'd contact them. */
  notes?: ReactNode;
  /** How many broadcasts they were sent and notes staff wrote, for the band to count. */
  sentAndNoted?: { broadcasts: number; notes: number };
  /** The card of their one-off emails (OneOffTable). */
  oneOffs?: ReactNode;
  /** The form to record an opt-out they told staff of (OptOutForm), under their consents. */
  optOut?: ReactNode;
  organisation: Organisation;
}) {
  const { activity, permissions, letters } = supporter;
  const usable = new Set(permissions.filter((p) => p.channel === "phone" && p.send !== "no").map((p) => p.address));
  const holding = held(supporter, usable, organisation);
  const events = eventsByDate(activity).filter((a) => a.kind === "luma-hosted" || !signupEvents.includes(a.href ?? ""));
  const shows = supporterShows(organisation);
  return (
    <>
      <SupporterBand
        organisation={organisation}
        supporter={supporter}
        counted={{ events: eventsCounted(activity), letters: letters.length, ...sentAndNoted }}
      />

      <Grid>
        <Column span={4}>
          {shows.events && (
            <Card title={copy.detail.eventsTitle} id="events">
              {events.length ? (
                <ListTable
                  columns={eventColumns(organisation)}
                  rows={events}
                  rowKey={(a) => `${a.kind}${a.at.toISOString()}${a.title}`}
                />
              ) : (
                <Empty>{copy.detail.noEvents}</Empty>
              )}
            </Card>
          )}
          {signups}
          {shows.letters && (
            <Card title={copy.detail.lettersTitle} id="letters">
              {letters.length ? (
                <ListTable columns={letterColumns(organisation)} rows={letters} rowKey={(l) => l.id} />
              ) : (
                <Empty>{copy.detail.noLetters}</Empty>
              )}
            </Card>
          )}
          {messages}
          {oneOffs}
        </Column>
        <Column span={2}>
          <Card look="aside" title={copy.detail.listsTitle} id="subscriptions">
            <PermissionTiles
              organisation={organisation}
              permissions={permissions}
              luma={supporter.luma}
              none={
                <Empty>
                  {supporter.summary.emails.length + supporter.summary.phones.length > 0
                    ? copy.detail.permissions.none.noAnswer
                    : copy.detail.permissions.none.noAddress}
                </Empty>
              }
            />
            {optOut}
          </Card>
          {notes}
        </Column>
      </Grid>
      <div className={styles.foot}>
        <details className={styles.footRow}>
          <summary>
            <h2 id="history">{copy.detail.activityTitle}</h2> <span className={styles.count}>{activity.length}</span>
          </summary>
          {activity.length === 0 ? (
            <Empty>{copy.detail.noActivity}</Empty>
          ) : (
            <ol className={styles.history} aria-labelledby="history">
              {activity.map((item, i) => (
                <li key={i}>
                  <span className={styles.when}>
                    {dayOnly(item) ? staffDate(item.at, organisation) : staffTime(item.at, organisation)}
                  </span>
                  <span>
                    {copy.detail.kinds[item.kind]} <Subject item={item} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </details>
        <details className={styles.footRow}>
          <summary>
            <h2 id="everything">{copy.detail.everythingTitle}</h2>{" "}
            <span className={styles.count}>{holding.length}</span>
          </summary>
          <ListTable columns={heldColumns(organisation)} rows={holding} rowKey={(h) => h.key} />
          {erase && <div className={styles.erase}>{erase}</div>}
        </details>
      </div>
    </>
  );
}
