import "server-only";
import { byChannel } from "@/lib/providers";
import { currentOrganisation } from "@/lib/server/organisation.server";
import type { Organisation } from "@/lib/organisations";
import type { MailingChoice } from "@/lib/mailings/fields";
import { standingConditions, type MailingRecipientValues } from "@/lib/mailings/doc";
import { askChoices } from "@/lib/mailings/recipients.server";
import { listAsks } from "@/lib/asks/records.server";
import { politicianValues } from "@/lib/politicians/letter-fields";
import { askStandings } from "@/lib/politicians/records.server";
import { SUPPORTER_FILTERS } from "@/lib/supporters/list-filters";
import { supportersSearch } from "@/lib/supporters/list-search";
import type { StoredFilter } from "@/lib/stored-filters";
import {
  BROADCAST_FIELDS,
  eventsOf,
  fieldWords,
  firstNameOf,
  HAS_MP,
  hasField,
  isMpStanding,
  MPS_OWN,
  mpLink,
  READERS_MP,
  registeredFor,
  toGoing,
  wroteIn,
  type BroadcastTerms,
  type LinkCampaign,
} from "./broadcasts";
import { MP_CHOICES } from "@/lib/supporters/mp-choices.server";
import { normalisePostcode } from "@/lib/postcodes";
import { staffDate } from "@/lib/staff-time";
import type { ContactPermission, Topic } from "@/lib/supporters/contact-permissions";
import { supporterShows, type SupporterRow } from "@/lib/supporters/supporters";
import { query } from "@/lib/server/db.server";
import {
  GOING,
  GOING_TO,
  listSupporters,
  supporterChoices,
  supportersFoundBy,
  WROTE_IN,
} from "@/lib/supporters/records.server";
import { broadcastsCopy } from "./copy";
import { pastTheirDays as pastDays, type AfterWhat, type Rolling } from "./rolling";
import { now } from "@/lib/now";

// Who a broadcast to supporters goes to: everyone the supporters list's filter
// finds, of whom those contact_permission() says yes for, by the broadcast's
// channel's way and topics. The list and the permissions are read when asked, so a
// stop made since the draft was opened counts. An event message goes under
// no topics: to everyone the filter finds who is going to one of its Event
// filter's events, at the address or number they registered with on Luma,
// whatever they've said yes or no to, but for an address that's blocked.

const copy = broadcastsCopy.broadcastPages;

/** A supporter a broadcast goes to: where, and what it's filled in with. */
export type SupporterRecipient = MailingRecipientValues & {
  id: number;
  /** None for someone with no name: their email is to their address alone, and the pages say they have none. */
  name: string | null;
  /** Their email address, or number, that said yes. */
  address: string;
  place: string | null;
  /** The broadcast's topics it said yes to, which it goes under. */
  topics: Topic[];
};

export type SupporterAudience = {
  recipients: SupporterRecipient[];
  /** How many of them are on none of our lists by its channel, whom only an event message reaches; none for any other. */
  offLists: number;
  /** The merge fields, with how many recipients lack a value for each and get its fallback. */
  fields: MailingChoice[];
  /** What a part can be only for, with how many recipients each covers. */
  conditions: MailingChoice[];
};

/** A part a broadcast's words can be only for: its condition, as its box says it, and as the editor's menu offers it. */
export type BroadcastPart = Required<Pick<MailingChoice, "id" | "label" | "group" | "option">> &
  Pick<MailingChoice, "searchable" | "under" | "notLabel" | "parent">;

/**
 * Every campaign a broadcast can link to, to write to their MP: those with
 * a page on the site, in the order the Campaign filter offers them.
 */
export async function siteCampaigns(): Promise<LinkCampaign[]> {
  const { campaigns } = await supporterChoices();
  return campaigns.filter((campaign) => campaign.onSite);
}

/**
 * Every part a broadcast's words can be only for, each group's choices as
 * a list's filter offers them: those with an MP; those who wrote to their
 * MP in each campaign, as the supporters list's Campaign filter does; those
 * going to each of our events, as its Event filter does; and last, in a
 * row of their own, where their MP stands on each ask, as the politicians
 * list's Ask filter offers it. Each only where the organisation has what it
 * needs (supporterShows()): MPs, campaigns' letters, and events.
 */
export async function broadcastParts(): Promise<BroadcastPart[]> {
  const conditions = copy.conditions;
  const organisation = await currentOrganisation();
  const shows = supporterShows(organisation);
  const [choices, asks] = await Promise.all([supporterChoices(), shows.mps ? listAsks() : []]);
  const filters = SUPPORTER_FILTERS({ ...choices, near: "", organisation });
  const options = (name: string, has: boolean) => (has ? filters.find((filter) => filter.name === name)!.options : []);
  return [
    ...(shows.mps
      ? [{ id: HAS_MP, label: conditions.hasMp, group: conditions.mpGroup, option: conditions.hasMpOption }]
      : []),
    ...options("campaign", shows.letters).map((option) => ({
      id: wroteIn(option.value),
      label: conditions.wrote(option.label),
      group: conditions.wroteGroup,
      option: option.label,
      ...(option.detail && { optionDetail: option.detail }),
    })),
    ...options("event", shows.events).map((option) => ({
      id: registeredFor(option.value),
      label: conditions.registered(option.label),
      group: conditions.registeredGroup,
      option: option.label,
      optionDetail: option.detail,
      searchable: true,
    })),
    ...askChoices(asks).map((choice) => ({
      ...choice,
      label: conditions.mpStands(choice.group, choice.option),
      notLabel: conditions.mpDoesNotStand(choice.group, choice.option),
      parent: conditions.mpAskGroup,
    })),
  ];
}

/**
 * The parts each of these supporters is in, as the supporters list's
 * filters find them: the campaigns they wrote to their MP in, and the
 * events they're going to.
 */
async function partsOf(ids: number[]): Promise<Map<number, string[]>> {
  const rows = await query<{ id: number; campaign: string | null; event: string | null }>(
    `SELECT w.id::int AS id, w.campaign, NULL AS event FROM (${WROTE_IN}) w WHERE w.id = ANY($1)
     UNION SELECT r.id::int, NULL, r.event FROM (${GOING_TO}) r WHERE r.id = ANY($1)`,
    [ids],
  );
  const parts = new Map<number, string[]>();
  for (const row of rows) {
    parts.set(row.id, [...(parts.get(row.id) ?? []), row.campaign ? wroteIn(row.campaign) : registeredFor(row.event!)]);
  }
  return parts;
}

/**
 * Each of these supporters' email addresses, the one we saw most recently
 * first: where their email goes when more than one said yes.
 */
async function newestEmails(ids: number[]): Promise<Map<number, string[]>> {
  const rows = await query<{ id: number; emails: string[] }>(
    `SELECT supporter_id::int AS id, array_agg(email ORDER BY seen DESC NULLS LAST, email) AS emails
     FROM (SELECT supporter_id, lower(trim(email)) AS email, max(seen_at) AS seen FROM supporter_identity
       WHERE supporter_id = ANY($1) GROUP BY 1, 2) e
     GROUP BY supporter_id`,
    [ids],
  );
  return new Map(rows.map((row) => [row.id, row.emails]));
}

/** The postcode that places a supporter, which finds their MP; null for one placed some other way, or not at all. */
function placingPostcode(row: Pick<SupporterRow, "place">): string | null {
  return row.place?.basis === "postcode" ? row.place.given : null;
}

/**
 * The MP of each of these postcodes, as the supporters' pages find it: the
 * MP in office for its constituency. By the postcode as postcode_places
 * keeps it, in capitals with no spaces.
 */
async function mpsOf(postcodes: string[]): Promise<Map<string, TheirMp>> {
  const rows = await query<{ postcode: string } & TheirMp>(
    `SELECT pp.postcode, m.id, m.name, m.constituency FROM postcode_places pp JOIN (${MP_CHOICES}) m ON m.constituency = pp.constituency
     WHERE pp.postcode = ANY(SELECT upper(replace(p, ' ', '')) FROM unnest($1::text[]) p)`,
    [postcodes],
  );
  return new Map(rows.map(({ postcode, ...mp }) => [postcode, mp]));
}

/** A supporter's MP: their politician ID, and as their merge values say them. */
type TheirMp = { id: number; name: string; constituency: string };

/**
 * The conditions each of `mps` meets by where they stand on each of
 * `asks` (standingConditions()), by their ID: one query for them all.
 */
async function conditionsOfMps(mps: TheirMp[], asks: string[]): Promise<Map<number, string[]>> {
  const standings = await askStandings([...new Set(mps.map((mp) => mp.id))]);
  return new Map([...standings].map(([id, theirs]) => [id, standingConditions(asks, theirs)]));
}

/**
 * A supporter's merge values, each field's fallback for those without it, and
 * the conditions they meet: a field they have, or a part they're in. Their
 * MP's name and constituency, with `mp` the MP of the postcode that places them;
 * the links to write to them are made as each copy goes (withWriteLinks).
 * Among `parts` are where their MP stands on each ask.
 */
function recipientValues(row: SupporterRow, parts: string[], mp: TheirMp | undefined): MailingRecipientValues {
  const given: Record<(typeof BROADCAST_FIELDS)[number], string | null | undefined> = {
    firstName: firstNameOf(row.name),
    name: row.name?.trim(),
  };
  return {
    values: {
      ...Object.fromEntries(BROADCAST_FIELDS.map((field) => [field, given[field] || copy.fallbacks[field]])),
      ...(mp && politicianValues(READERS_MP, mp)),
    },
    meets: [...BROADCAST_FIELDS.filter((field) => given[field]).map(hasField), ...(mp ? [HAS_MP] : []), ...parts],
  };
}

/** Which of someone's answers say yes to a broadcast on these terms. A text goes to a number that said yes by text, never by call. */
function yesesFor(permissions: ContactPermission[], { channel, topics }: BroadcastTerms): ContactPermission[] {
  return permissions.filter((one) => one.way === channel && topics.includes(one.topic) && one.send === "yes");
}

/**
 * How many each broadcast goes to, as supporterAudience() counts them, in its
 * order: for a list of broadcasts, which would otherwise find each one's
 * recipients in turn. Two rounds of the database, however many broadcasts
 * (supportersFoundBy), and each event message's recipients, found by
 * themselves, as they're few.
 */
export async function audienceSizes(broadcasts: { filter: StoredFilter; terms: BroadcastTerms }[]): Promise<number[]> {
  const [found, going] = await Promise.all([
    supportersFoundBy(
      broadcasts.filter(({ terms }) => !toGoing(terms)).map(({ filter }) => supportersSearch(filter.params).filter),
    ),
    Promise.all(
      broadcasts
        .filter(({ terms }) => toGoing(terms))
        .map(async ({ filter, terms }) => (await goingTo(filter, terms)).length),
    ),
  ]);
  return broadcasts.map(({ terms }) =>
    toGoing(terms) ? going.shift()! : found.shift()!.filter((answers) => yesesFor(answers, terms).length).length,
  );
}

/**
 * Where each of these supporters registered for any of `events` they're
 * still going to, newest registration first: the email address of their Luma
 * account, and the number they gave, if any.
 */
async function registrations(
  ids: number[],
  events: string[],
): Promise<Map<number, { email: string; phone: string | null }[]>> {
  const rows = await query<{ id: number; email: string; phone: string | null }>(
    `SELECT k.supporter_id::int AS id, p.email, g.phone
     FROM luma_guests g JOIN supporter_links k ON k.luma_user_id = g.user_id JOIN luma_people p ON p.user_id = g.user_id
     WHERE k.supporter_id = ANY($1) AND g.event_id = ANY($2) AND ${GOING}
     ORDER BY g.registered_at DESC, g.id`,
    [ids, events],
  );
  const theirs = new Map<number, { email: string; phone: string | null }[]>();
  for (const { id, ...where } of rows) theirs.set(id, [...(theirs.get(id) ?? []), where]);
  return theirs;
}

/** Those of `addresses` that are blocked: one that bounced, or whose owner said our email was spam. */
export async function blockedAddresses(addresses: string[]): Promise<Set<string>> {
  const rows = await query<{ address: string }>(
    "SELECT DISTINCT address FROM consent_stops WHERE reason = 'blocked' AND address = ANY($1::text[])",
    [addresses],
  );
  return new Set(rows.map((row) => row.address));
}

/** Someone a broadcast goes to: the supporters list's row for them, where their copy goes, and the topics it goes under. */
type Found = { row: SupporterRow; address: string; topics: Topic[] };

/**
 * Who an event message with this filter goes to: those the filter finds who
 * are going to one of its events, one copy each, to the address of their
 * newest registration for one that isn't blocked, or for a text, the number
 * of their newest that gave one. No one, with no event chosen.
 */
async function goingTo(filter: StoredFilter, { channel }: BroadcastTerms): Promise<Found[]> {
  const events = eventsOf(filter.params);
  if (events.length === 0) return [];
  const { supporters } = await listSupporters(supportersSearch(filter.params).filter, null);
  const registered = await registrations(
    supporters.map((row) => row.id),
    events,
  );
  const at = (row: SupporterRow) =>
    registered.get(row.id)!.flatMap((one) => byChannel(channel, { email: one.email, text: one.phone ?? [] }));
  // A number's blocks are asked of as its text goes (checkCopies in sending.server.ts).
  const blocked = await byChannel(channel, {
    email: () => blockedAddresses(supporters.flatMap(at)),
    text: async () => new Set<string>(),
  })();
  return supporters.flatMap((row) => {
    const address = at(row).find((one) => !blocked.has(one));
    return address ? [{ row, address, topics: [] }] : [];
  });
}

/**
 * Who a broadcast under a consent list goes to: those the filter finds with
 * an address or number that said yes to one of its topics by its channel,
 * one copy each, to the newest of them, under the topics it said yes to.
 */
async function onList(filter: StoredFilter, terms: BroadcastTerms): Promise<Found[]> {
  const { supporters } = await listSupporters(supportersSearch(filter.params).filter, null);
  const emails = await newestEmails(supporters.map((row) => row.id));
  return supporters.flatMap((row) => {
    const yeses = yesesFor(row.permissions, terms);
    if (!yeses.length) return [];
    // The list has their numbers newest first.
    const newestFirst = byChannel(terms.channel, { email: () => emails.get(row.id)!, text: () => row.phones })();
    const address = newestFirst.find((one) => yeses.some((yes) => yes.address === one))!;
    const topics = terms.topics.filter((topic) => yeses.some((one) => one.address === address && one.topic === topic));
    return [{ row, address, topics }];
  });
}

/**
 * When each of `ids` did what a rolling broadcast counts from
 * (`afterWhat`), by their ID: their earliest sign-up for one of `events`
 * they're still going by, or when we first saw them. Anyone who never
 * signed up for one isn't in it.
 */
export async function countedFrom(ids: number[], afterWhat: AfterWhat, events: string[]): Promise<Map<number, Date>> {
  const rows = await (afterWhat === "event-signup"
    ? query<{ id: number; at: Date }>(
        `SELECT k.supporter_id::int AS id, min(g.registered_at) AS at
         FROM luma_guests g JOIN supporter_links k ON k.luma_user_id = g.user_id
         WHERE k.supporter_id = ANY($1) AND g.event_id = ANY($2) AND ${GOING} GROUP BY k.supporter_id`,
        [ids, events],
      )
    : query<{ id: number; at: Date }>("SELECT id::int AS id, first_seen_at AS at FROM supporters WHERE id = ANY($1)", [
        ids,
      ]));
  return new Map(rows.map((row) => [row.id, row.at]));
}

/** Those of `recipients` a rolling broadcast is due to now: those who did what it counts from its days ago or more. */
export async function pastTheirDays<T extends { id: number }>(
  recipients: T[],
  rolling: Pick<Rolling, "afterDays" | "afterWhat">,
  events: string[],
): Promise<T[]> {
  const times = await countedFrom(
    recipients.map((one) => one.id),
    rolling.afterWhat,
    events,
  );
  return recipients.filter((one) => times.has(one.id) && pastDays(times.get(one.id)!, rolling.afterDays, now()));
}

/**
 * Who a broadcast with this filter, channel and topics goes to, and what its
 * words can use: those the filter finds with an address or number that said
 * yes (onList), which its Consent filter finds only them already, this being
 * the check as sending makes it; or for an event message, those going to
 * its events (goingTo).
 */
export async function supporterAudience(filter: StoredFilter, terms: BroadcastTerms): Promise<SupporterAudience> {
  const found = await (toGoing(terms) ? goingTo : onList)(filter, terms);
  const [parts, inParts, mps, asks, campaigns] = await Promise.all([
    broadcastParts(),
    partsOf(found.map(({ row }) => row.id)),
    mpsOf(found.flatMap(({ row }) => placingPostcode(row) ?? [])),
    listAsks(),
    siteCampaigns(),
  ]);
  const standing = await conditionsOfMps(
    [...mps.values()],
    asks.map((ask) => ask.slug),
  );
  const recipients = found.map(({ row, address, topics }): SupporterRecipient => {
    const postcode = placingPostcode(row);
    const mp = postcode ? mps.get(normalisePostcode(postcode)) : undefined;
    const values = recipientValues(row, [...(inParts.get(row.id) ?? []), ...(mp ? standing.get(mp.id)! : [])], mp);
    return { id: row.id, name: row.name?.trim() || null, address, place: row.place?.name ?? null, topics, ...values };
  });
  const onAList = ({ row }: Found) => row.permissions.some((one) => one.way === terms.channel && one.send === "yes");
  return {
    recipients,
    offLists: found.filter((one) => !onAList(one)).length,
    ...broadcastChoices(recipients, parts, campaigns, await currentOrganisation()),
  };
}

/**
 * What a broadcast's words can use, for these `recipients`: each merge field,
 * with how many lack it and get its fallback, a link to write to their MP in
 * each of `campaigns` among them, and each of `parts`, with how many it
 * covers, and for one about where their MP stands, how many have an MP, as
 * only they can meet it or not.
 */
export function broadcastChoices(
  recipients: Pick<SupporterRecipient, "meets">[],
  parts: BroadcastPart[],
  campaigns: readonly LinkCampaign[],
  organisation: Organisation,
): Pick<SupporterAudience, "fields" | "conditions"> {
  const covering = (id: string) => recipients.filter((recipient) => recipient.meets.includes(id)).length;
  const words = fieldWords(campaigns);
  const withMp = covering(HAS_MP);
  return {
    fields: [
      ...BROADCAST_FIELDS.map((id) => ({
        id,
        label: words[id],
        lacking: recipients.length - covering(hasField(id)),
        fallback: true,
      })),
      // With no fallback, but usable all the same: scheduling stops while one is outside a part for those with an MP,
      // unless the filter finds only them (onlyWithMp). Only where the organisation has MPs.
      ...(supporterShows(organisation).mps ? MPS_OWN : []).map((id) => ({
        id,
        label: words[id],
        lacking: recipients.length - withMp,
        onlyInPart: true,
      })),
      // A link for each campaign is one lozenge, whose menu picks the campaign.
      ...campaigns.map((campaign) => ({
        id: mpLink(campaign.slug),
        label: words[mpLink(campaign.slug)],
        lacking: recipients.length - withMp,
        onlyInPart: true,
        group: copy.mpFieldWords.linkGroup,
        option: campaign.title,
        ...(campaign.lastLetterAt && { optionDetail: staffDate(campaign.lastLetterAt, organisation) }),
      })),
    ],
    conditions: parts.map((part) => ({
      ...part,
      covers: covering(part.id),
      ...(isMpStanding(part.id) && { among: covering(HAS_MP) }),
    })),
  };
}
