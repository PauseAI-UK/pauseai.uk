// The supporters list's filter bar (lib/staff-list-filters.ts).
import { nearTakes, postalCodeNameOf, regionsOf, type Organisation } from "@/lib/organisations";
import type { ReactNode } from "react";
import { WAYS, listsBy, listValue, type ConsentSettings, type List, type Way } from "./contact-permissions";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import type { SupporterChoices, SupportersPage } from "./records.server";
import { SUPPORTERS_LIST } from "./supporters-list";
import { staffDate } from "@/lib/staff-time";
import { ANY_MP, supporterShows } from "./supporters";
import { supportersCopy } from "./copy";
import { politiciansCopy } from "@/lib/politicians/copy";
import { listFilters, choicesOf, listedChoices } from "@/lib/staff-list-filters";

/**
 * The Consent filter's choices at an organisation, in its order: by email,
 * then text, then call, each its lists that go by it in its lists' order, so
 * the same one sits on the same row under each heading.
 */
export function listOrder(consent: ConsentSettings): { list: List; way: Way }[] {
  return WAYS.flatMap((way) => listsBy(way, consent).map((list) => ({ list, way })));
}

/** The words in the Near chip: where it found, or that it couldn't; as typed, when it wasn't looked up. */
function nearWords(text: string, found: SupportersPage["near"]): string {
  const copy = supportersCopy.supporters.filters;
  if (found === undefined) return text;
  if (found === "failed") return copy.failed(text);
  return found ? found.place : copy.notFound(text);
}

/**
 * What the supporters list's bar offers: the badges its supporters can have, the events, campaigns and MPs there are; the
 * Near filter as typed, and what it found, once looked up; and each
 * channel's icon, for the Subscriptions filter's headings.
 */
export type SupporterBarChoices = SupporterChoices & {
  near: string;
  /** Whose list it is, for its choices' dates. */
  organisation: Organisation;
  found?: SupportersPage["near"];
  channelIcon?: (way: Way) => ReactNode;
  /** What a Consent filter's list means by its way, after it in a menu. */
  listHelp?: (list: List, way: Way) => ReactNode;
};

/**
 * The supporters list's filters. Consent, the contact filter, is first, as
 * it's who a message can go to, and has its own button. Its choices are
 * each list by each way, as those on it, a chip for each way; one by email
 * or phone shows that column. Then those named after a column, in the
 * columns' order: their activities; the events they registered for;
 * whether they wrote in a campaign; and when they were first seen, last
 * registered for an event or unsubscribed, the lists the dashboard's tiles
 * open, the last two only from those tiles. Last, where they are, which
 * the Place column shows but none is named after: how near somewhere,
 * their MP and their nation or state. Activities, consents, nations or
 * states, MPs and events can each be chosen more than once; a supporter is in
 * one and has one MP. The filters by an event, a campaign and an MP are
 * there only where the organisation has those parts (supporterShows()).
 */
export const SUPPORTER_FILTERS = listFilters(
  SUPPORTERS_LIST,
  ({ badges, events, campaigns, mps, near, found, channelIcon, listHelp, organisation }: SupporterBarChoices) => {
    const copy = supportersCopy.supporters.filters;
    const { columns } = supportersCopy.supporters;
    const shows = supporterShows(organisation);
    const windows = (name: "first" | "registered" | "unsubscribed") =>
      listedChoices(SUPPORTERS_LIST, name, organisation, (days) => staffVocabulary.filters.lastDays(Number(days)));
    return {
      contact: {
        label: columns.subscriptions,
        // Who a message can go to, so its own button. Each list includes those it should, so one at a time.
        own: true,
        oneAtATime: true,
        // Each list under its way's heading, as those on it by that way.
        options: listOrder(organisation.consent).map(({ list, way }) => ({
          value: listValue(list, way),
          label: copy.lists[list],
          help: listHelp?.(list, way),
          group: { label: copy.ways[way], icon: channelIcon?.(way), chip: copy.wayChips[way] },
        })),
      },
      activity: {
        label: columns.badges,
        options: badges.map((badge) => ({ value: badge, label: supportersCopy.supporters.badges[badge] })),
      },
      ...(shows.events && {
        event: {
          label: copy.event,
          searchable: true,
          options: events.map((event) => ({
            value: event.id,
            label: event.name,
            detail: staffDate(event.startAt, organisation, undefined, event.timeZone),
          })),
        },
      }),
      ...(shows.letters && {
        campaign: {
          label: copy.campaign,
          options: campaigns.map((campaign) => ({
            value: campaign.slug,
            label: campaign.title,
            ...(campaign.lastLetterAt && { detail: staffDate(campaign.lastLetterAt, organisation) }),
          })),
        },
        wrote: { label: copy.campaign, after: "campaign", options: choicesOf(copy.wrote) },
      }),
      first: { label: copy.first, options: windows("first") },
      ...(shows.events && { registered: { label: copy.registered, options: windows("registered"), linkedOnly: true } }),
      unsubscribed: { label: copy.unsubscribed, options: windows("unsubscribed"), linkedOnly: true },
      near: {
        label: copy.near,
        options: near ? [{ value: near, label: nearWords(near, found) }] : [],
        place: {
          within: "within",
          placeholder: copy.nearPlaceholder(postalCodeNameOf(organisation).one, nearTakes(organisation)),
          distances: listedChoices(SUPPORTERS_LIST, "within", organisation, (n) => copy.miles(Number(n))),
        },
      },
      ...(shows.mps && {
        mp: {
          label: politiciansCopy.politician.roles.commons,
          oneEach: true,
          searchable: true,
          // Any MP, as a broadcast with fields about the reader's MP needs, until something's typed; then the MPs.
          options: [
            { value: ANY_MP, label: copy.anyMp, untyped: true, leftOut: copy.noMp },
            ...mps.map((mp) => ({ value: String(mp.id), label: staffVocabulary.mpChoice(mp.name, mp.constituency) })),
          ],
        },
      }),
      nation: {
        label: regionsOf(organisation).label,
        oneEach: true,
        options: listedChoices(SUPPORTERS_LIST, "nation", organisation, (code) => regionsOf(organisation).names[code]),
      },
    };
  },
);
