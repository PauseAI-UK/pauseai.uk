import type { Organisation } from "@/lib/organisations";
import { anyListOf, contactStates, listValue, TOPICS, type Topic } from "@/lib/supporters/contact-permissions";
import { toText } from "@/lib/letters/format";
import { NOT_ASK_SLUGS } from "@/lib/asks/asks";
import {
  fieldsIn,
  greetingLetter,
  inlinesOf,
  isBlankMailing,
  letterFor,
  plainCondition,
  type MailingDoc,
  type MailingRecipientValues,
} from "@/lib/mailings/doc";
import { SENDING_DAYS, WAIT_DAYS } from "./days";
import { byChannel, type Channel, type Provider } from "@/lib/providers";
import { now } from "@/lib/now";
import { phoneWords } from "@/lib/phone";
import type { Country } from "@/lib/organisations";
import { staffDate } from "@/lib/staff-time";
import {
  fieldName,
  politicianFields,
  politicianLabels,
  politicianValues,
  type PoliticianFields,
} from "@/lib/politicians/letter-fields";
import { site } from "@/lib/content/pauseai-uk/site";
import { anyAndNone, valuesOf, type Params, type ParamValue } from "@/lib/list-params";
import { supportersSearch } from "@/lib/supporters/list-search";
import type { SortColumns } from "@/lib/staff-sort";
import { broadcastsCopy } from "./copy";
import {
  forTemplate,
  WAIT_REASON_FACTS,
  waitReasonOf,
  type PauseWaitReason,
  type StopReason,
  type TemplateWaitReason,
  type WaitReason,
} from "./statuses";
import {
  BUTTON_PROBLEMS,
  buttonProblems,
  inOrder,
  placeWords,
  type ButtonProblem,
  type TextButton,
  type TextHeader,
  type TextPlace,
  type TextTemplateParts,
} from "./text-parts";

// The rules of broadcasts to supporters, for the server to keep and the pages
// to say: how the Consent filter fixes a broadcast's channel and topics, its
// merge fields, what it costs, and what stops it being scheduled.

/**
 * Who dealt with a reply or sent an answer when the site did it itself,
 * not staff: a STOP replied to a text, kept as an opt-out and answered.
 */
export const SITE_ACTOR = "pauseai.uk";

/** The emoji staff can put on someone's message to us on WhatsApp. */
export const REACTIONS = ["👍", "❤️", "🙏"] as const;

/** How long after someone's message WhatsApp still delivers an emoji we put on it. */
export const REACTION_DAYS = 30;

/**
 * What the recipients on a broadcast's page sort by, each with the
 * direction a first click gives: who, by name, as they're listed unless
 * another is chosen; or when their copy last changed, the newest first.
 */
export const RECIPIENT_SORTS = { who: "asc", changed: "desc" } as const satisfies SortColumns<string>;
export type RecipientSort = keyof typeof RECIPIENT_SORTS;

/** How a broadcast goes, an email or a text (CHANNELS, lib/providers.ts); its provider is what sends it. */
export type BroadcastChannel = Channel;

/**
 * What a broadcast is, fixed when it's made: its channel, and the topics
 * whose yes by it it goes under, one or more, in TOPICS' order: a yes to any
 * of them is enough. Under none, it's an event message (toGoing).
 */
export type BroadcastTerms = { channel: BroadcastChannel; topics: Topic[] };

/**
 * Whether a broadcast is an event message: under no consent list, to
 * everyone going to the events its Event filter names, whatever they've
 * said yes or no to, as it's only about those events. `mailings.to_going`
 * keeps it.
 */
export function toGoing(terms: Pick<BroadcastTerms, "topics">): boolean {
  return terms.topics.length === 0;
}

/**
 * The events an event message goes to those going to: those the Event
 * filter finds in the supporters list's `params`, not those it leaves out,
 * as the list's own parser reads them.
 */
export function eventsOf(params: Params): string[] {
  return supportersSearch(params).filter.event ?? [];
}

/**
 * Whether the supporters list's `params` find only those with an MP: its MP
 * filter's Any MP, or particular MPs, as each finds only those whose
 * postcode has one. The broadcast's fields about their MP then need no part
 * for those with one, whoever joins its audience before it goes.
 */
export function onlyWithMp(params: Params): boolean {
  const filter = supportersSearch(params).filter;
  return Boolean(filter.hasMp || filter.mp);
}

/** A new email's words: the greeting to their first name, a line to write on, and the signature. */
export const BROADCAST_START: MailingDoc = greetingLetter(
  broadcastsCopy.broadcastPages.greeting,
  "firstName",
  broadcastsCopy.broadcastPages.signature,
);

/**
 * Whether a broadcast has words of its own: a subject, a template chosen, or
 * words that aren't a new email's start. Until it has, its Consent can move
 * to the other channel, as nothing written is lost.
 */
export function hasWords(broadcast: { subject: string; body: MailingDoc; templateId: number | null }): boolean {
  return (
    Boolean(broadcast.subject.trim()) ||
    broadcast.templateId !== null ||
    (!isBlankMailing(broadcast.body) && JSON.stringify(broadcast.body) !== JSON.stringify(BROADCAST_START))
  );
}

/**
 * A broadcast's channel and topics, from the supporters list's Consent
 * filter: topics by one way, email or text, each answered yes. Undefined for
 * anything else: yeses by two ways, as a broadcast goes one way, a no or
 * unsure, or calls, which aren't broadcast. What the filter leaves out
 * doesn't count.
 */
export function broadcastTerms(contact: ParamValue | undefined): BroadcastTerms | undefined {
  const [found] = anyAndNone(valuesOf(contact), contactStates);
  if (!found?.length) return undefined;
  const [{ way }] = found;
  if (way === "call" || found.some((state) => state.send !== "yes" || state.way !== way)) return undefined;
  return { channel: way, topics: TOPICS.filter((topic) => found.some((state) => state.topic === topic)) };
}

/**
 * The Consent filter's values for a broadcast's terms, which broadcastTerms
 * reads back: its list's one value, or a value for each topic for terms
 * that are no one list, as a broadcast from before the lists may be. None
 * for an event message, which is under no consent.
 */
export function termsValues(terms: BroadcastTerms): string[] {
  // A broadcast's channel is the way its consent was given.
  const way = terms.channel;
  const list = anyListOf(terms.topics);
  return list ? [listValue(list, way)] : terms.topics.map((topic) => `${way}:${topic}:yes`);
}

/** The writer's choice of those going to events, by a channel: no Consent filter's value, so told from one. */
export function goingChoice(channel: BroadcastChannel): string {
  return `${channel}:going`;
}

/** A broadcast's terms as one choice in the writer: its Consent filter's values with a space between, or those going. */
export function consentChoice(terms: BroadcastTerms): string {
  return toGoing(terms) ? goingChoice(terms.channel) : termsValues(terms).join(" ");
}

/** The terms of a choice in the writer, as consentChoice writes it. */
export function choiceTerms(choice: string): BroadcastTerms | undefined {
  const channel = (["email", "text"] as const).find((one) => goingChoice(one) === choice);
  return channel ? { channel, topics: [] } : broadcastTerms(choice.split(" "));
}

/** `days` after a time. */
const daysAfter = (from: Date, days: number): Date => new Date(new Date(from).getTime() + days * 24 * 60 * 60 * 1000);

/**
 * When a broadcast waiting for CiviCRM stops: WAIT_DAYS after it began to
 * wait, whether that was at its time or days into sending.
 */
export const waitStopsAt = (waitingSince: Date): Date => daysAfter(waitingSince, WAIT_DAYS);

/**
 * How long a broadcast rests once its sender can't send for now, or two of
 * its copies have failed in a row, before another is tried: a little under
 * two of the sending's 15-minute runs, so the second run after tries again.
 */
export const REST_MINUTES = 25;

/** When a broadcast resting since `since` tries again. */
export const restsUntil = (since: Date): Date => new Date(new Date(since).getTime() + REST_MINUTES * 60 * 1000);

/** The most minutes after its time a broadcast can finish: SENDING_DAYS. */
export const MOST_FINISH_MINUTES = SENDING_DAYS * 24 * 60;

/**
 * How long after its time a broadcast can keep trying to reach those it
 * hasn't, in minutes, the shortest first: half a day, under the day WhatsApp
 * holds a text back (HELD_HOURS in sending.server.ts), so a text that mustn't
 * arrive late never does; then each day up to SENDING_DAYS.
 */
export const FINISH_CHOICES: number[] = [12 * 60, ...Array.from({ length: SENDING_DAYS }, (_, i) => (i + 1) * 24 * 60)];

/** What a broadcast keeps of when it goes and when it stops: its time, and its finish, or a rolling one's end. */
export type BroadcastTimes = {
  dueAt: Date;
  finishMinutes: number | null;
  endsAt: Date | null;
  /** A rolling one's days after (lib/broadcasts/rolling.ts); none for one that goes once. */
  afterDays: number | null;
};

/**
 * When a broadcast that hasn't all gone stops, as it's kept: a rolling
 * one's end (lib/broadcasts/rolling.ts), a day staff picked, or never, for
 * one with no last day, which goes on till staff stop it; else its finish,
 * `finishMinutes` after its time, or with none, SENDING_DAYS after it, kept
 * from its time, so it moves with it.
 */
export const sendingStopsAt = (broadcast: BroadcastTimes): Date | null => {
  if (broadcast.endsAt) return new Date(broadcast.endsAt);
  return broadcast.afterDays === null ? finishAt(broadcast) : null;
};

/** When a broadcast that goes once stops trying: `finishMinutes` after its time, or with none, SENDING_DAYS. */
export const finishAt = (broadcast: Pick<BroadcastTimes, "dueAt" | "finishMinutes">): Date =>
  new Date(new Date(broadcast.dueAt).getTime() + (broadcast.finishMinutes ?? MOST_FINISH_MINUTES) * 60 * 1000);

/**
 * When a broadcast waiting since `waitingSince` for WhatsApp to approve its
 * text stops: at its finish (sendingStopsAt), however long that is; for a
 * rolling one with no last day, WAIT_DAYS on, as a wait for CiviCRM does.
 */
export const approvalEndsAt = (waitingSince: Date, broadcast: BroadcastTimes): Date =>
  sendingStopsAt(broadcast) ?? waitStopsAt(waitingSince);

/** Whether a finish, in minutes after a broadcast's time, is one it can have: one of FINISH_CHOICES, or none for the most. */
export const finishFits = (finishMinutes: number | null): boolean =>
  finishMinutes === null || FINISH_CHOICES.includes(finishMinutes);

/** A finish chosen, in minutes after a broadcast's time, as a broadcast keeps it: none for the most, SENDING_DAYS. */
export const finishKept = (minutes: number): number | null => (minutes === MOST_FINISH_MINUTES ? null : minutes);

/**
 * When a broadcast waiting since `waitingSince` stops, if what it waits for
 * doesn't come: WAIT_DAYS on, or at its finish (sendingStopsAt), if that's
 * sooner.
 */
export function waitEndsAt(waitingSince: Date, broadcast: BroadcastTimes): Date {
  const waited = waitStopsAt(waitingSince);
  const out = sendingStopsAt(broadcast);
  return out && out < waited ? out : waited;
}

/** When a broadcast waiting since `waitingSince` for `reason` stops, if what it waits for doesn't come: its finish, or the sooner of WAIT_DAYS on and that. */
export const waitingEndsAt = (reason: WaitReason, waitingSince: Date, broadcast: BroadcastTimes): Date =>
  WAIT_REASON_FACTS[reason].tillFinish ? approvalEndsAt(waitingSince, broadcast) : waitEndsAt(waitingSince, broadcast);

/**
 * Why nothing of a broadcast is going out for now, though it's sending, or
 * past its time: it waits for CiviCRM, till it answers or the wait ends, or
 * for WhatsApp to approve a text's words, till its finish; it
 * rests after its sends failed, till when; all it has left are texts
 * WhatsApp held, how many, when the first is next tried, and when it stops
 * if they haven't gone; or what sends it can send no more today. Or, all
 * sent, some of its emails are delayed (a soft bounce, or Postmark's
 * silence), how many, and when those still delayed become errors. Or its
 * provider can't send now, as a Gmail no longer connected. The list of
 * broadcasts and a broadcast's own page both say it from this.
 */
export type SendingPause =
  | Waiting<PauseWaitReason>
  | Waiting<TemplateWaitReason>
  | { kind: "resting"; until: Date }
  /** Texts WhatsApp held, and when it gives up on them; never, for a rolling broadcast with no last day. */
  | { kind: "held"; held: number; until: Date; stopsAt: Date | null }
  | { kind: "limit"; provider: Provider }
  | { kind: "unready"; provider: Provider; from: string }
  | { kind: "delayed"; delayed: number; stopsAt: Date };

/** A broadcast waiting for `R`, what CiviCRM last said, and when it stops if what it waits for doesn't come. */
type Waiting<R extends WaitReason> = { kind: "waiting"; reason: R; said: string | null; endsAt: Date };

/** A pause a pause's strip and the list say: any but a wait for a template, which the broadcast's own strip and sentence say. */
export type ShownPause = Exclude<SendingPause, Waiting<TemplateWaitReason>>;

/** `pause`, if a pause's strip and the list say it (ShownPause), or null. */
export function shownPause(pause: SendingPause | null): ShownPause | null {
  return pause && !forTemplatePause(pause) ? pause : null;
}

/** Whether `pause` is a wait for a template (forTemplate). */
const forTemplatePause = (pause: SendingPause): pause is Waiting<TemplateWaitReason> =>
  pause.kind === "waiting" && forTemplate(pause.reason);

/**
 * A broadcast's pause (SendingPause), the first that applies, or none: one
 * scheduled can only be waiting, past its time, for CiviCRM or WhatsApp's
 * approval; one sending can be any but delayed; one sent, only delayed. `toGo` is how many of its
 * copies can go now, `held` how many are delayed (WhatsApp's, the first
 * tried again at `heldTill`, while it's sending; once it's sent, every copy
 * has gone, so they're emails delayed after); `atLimit`, whether what sends
 * it can send no more today; `ready`, whether its provider can send now.
 */
export function sendingPause(broadcast: {
  state: string;
  provider: Provider;
  sentFrom: string | null;
  dueAt: Date | null;
  finishMinutes: number | null;
  endsAt: Date | null;
  afterDays: number | null;
  waitingSince: Date | null;
  waitReason: StopReason | null;
  waitSaid: string | null;
  restingUntil: Date | null;
  toGo: number;
  held: number;
  heldTill: Date | null;
  atLimit: boolean;
  ready: boolean;
}): SendingPause | null {
  if (!broadcast.dueAt) return null;
  const timed = {
    dueAt: broadcast.dueAt,
    finishMinutes: broadcast.finishMinutes,
    endsAt: broadcast.endsAt,
    afterDays: broadcast.afterDays,
  };
  if (broadcast.state === "sent" && broadcast.held > 0) {
    // Sent, it has stopped trying, so it has a time it stops: a rolling one with no last day is never sent.
    return { kind: "delayed", delayed: broadcast.held, stopsAt: sendingStopsAt(timed)! };
  }
  const sending = broadcast.state === "sending";
  if (!sending && broadcast.state !== "scheduled") return null;
  const reason = waitReasonOf(broadcast.waitReason);
  if (reason && broadcast.waitingSince) {
    return {
      kind: "waiting",
      reason,
      said: broadcast.waitSaid,
      endsAt: waitingEndsAt(reason, broadcast.waitingSince, timed),
    };
  }
  if (!sending) return null;
  if (broadcast.restingUntil) return { kind: "resting", until: broadcast.restingUntil };
  if (broadcast.toGo === 0 && broadcast.heldTill) {
    return {
      kind: "held",
      held: broadcast.held,
      until: broadcast.heldTill,
      stopsAt: sendingStopsAt(timed),
    };
  }
  if (!broadcast.ready) return { kind: "unready", provider: broadcast.provider, from: broadcast.sentFrom ?? "" };
  return broadcast.atLimit ? { kind: "limit", provider: broadcast.provider } : null;
}

/**
 * How many days a broadcast to `recipients` takes to send, by what can send
 * `remaining` more today and `daily` each day after: one, with no limit
 * (null). Today's count as the first day's, whenever it's scheduled for, as
 * what it will have left then can't be known.
 */
export function sendingDays(recipients: number, remaining: number | null, daily: number | null): number {
  if (remaining === null || daily === null || recipients <= remaining) return 1;
  return 1 + Math.ceil((recipients - remaining) / daily);
}

/** The merge fields of a broadcast to supporters that everyone can be given: those without a value get its fallback. */
export const BROADCAST_FIELDS = ["firstName", "name"] as const;

/**
 * The reader's MP's own fields, the MP being the one in office for the
 * constituency of the postcode that places them: their name and
 * constituency, as `mpName` and `mpConstituency`. The reader's own name is
 * a field too, so the MP's says whose it is.
 */
export const READERS_MP = {
  fields: ["name", "constituency"],
  whose: "mp",
  othersNamed: true,
} as const satisfies PoliticianFields;

/** The field of the reader's MP's name. */
export const MP_NAME = fieldName(READERS_MP, "name");

/** What starts the field of a link to write to their MP in a campaign, before the campaign's slug. */
const MP_LINK = "mpLink:";

/** The field of a link for the reader to write to their MP in campaign `slug`, with their name and postcode filled in. */
export function mpLink(slug: string): string {
  return `${MP_LINK}${slug}`;
}

/** The campaign a field links to write to their MP in, by its slug; undefined for any other field. */
export function mpLinkCampaign(field: string): string | undefined {
  return field.startsWith(MP_LINK) ? field.slice(MP_LINK.length) : undefined;
}

/**
 * The reader's MP's own fields (READERS_MP), by their names in a broadcast.
 * None has a fallback, as there's nothing to say in place of an MP, so
 * they go only to those with one (mpFieldSeenWithoutMp), as a link to
 * write to them does.
 */
export const MPS_OWN = politicianFields(READERS_MP).map((field) => field.id);

/**
 * A campaign whose page a broadcast can link to, to write to the reader's
 * MP: one with a page on the site (siteCampaigns), with when its latest
 * letter was written, if it has any.
 */
export type LinkCampaign = { slug: string; title: string; lastLetterAt: Date | null };

/** The links to write to their MP among `fields`, as a broadcast's words use them (fieldsIn). */
export function mpLinksAmong(fields: string[]): string[] {
  return fields.filter((field) => mpLinkCampaign(field) !== undefined);
}

/** The fields a broadcast's words use: its own, and a text's second version's. */
export function writtenFields(broadcast: { body: MailingDoc; textVersion?: { body: MailingDoc } | null }): string[] {
  return [...fieldsIn(broadcast.body), ...(broadcast.textVersion ? fieldsIn(broadcast.textVersion.body) : [])];
}

/** Whether a field is about the reader's MP, so has no fallback. */
export function isMpField(field: string): boolean {
  return MPS_OWN.includes(field) || mpLinkCampaign(field) !== undefined;
}

/** The condition that someone has an MP, which every field about their MP needs. */
export const HAS_MP = `has:${MP_NAME}`;

/**
 * Whether a condition, with NOT_CONDITION or without, is about where the
 * reader's MP stands on an ask, "<ask>:<level>" (answerCondition()): any
 * but the broadcast's own, which start with words no ask's slug can be
 * (NOT_ASK_SLUGS), "has:", "wrote:" and "event:".
 */
export function isMpStanding(condition: string): boolean {
  return !NOT_ASK_SLUGS.includes(plainCondition(condition).split(":")[0]);
}

/** Whether only readers with an MP get a part for `condition`: one for those with an MP, or about where their MP stands, Only or Except (bodyFor()). */
function needsMp(condition: string): boolean {
  return condition === HAS_MP || isMpStanding(condition);
}

/**
 * A broadcast's words as `reader` gets them, to fill in with letterFor():
 * for a reader with no MP, without the parts about where their MP stands on
 * an ask, Only or Except, as such a part says nothing of them.
 */
export function bodyFor(body: MailingDoc, reader: MailingRecipientValues): MailingDoc {
  if (reader.meets.includes(HAS_MP)) return body;
  return {
    ...body,
    content: body.content.filter((block) => block.type !== "onlyFor" || !isMpStanding(block.attrs.condition)),
  };
}

/**
 * Each merge field's words, as a template's row and a title say it, with a
 * link to write to their MP in each of `campaigns`.
 */
export function fieldWords(campaigns: readonly Pick<LinkCampaign, "slug" | "title">[]): Record<string, string> {
  return {
    ...broadcastsCopy.broadcastPages.fieldWords,
    ...politicianLabels(READERS_MP),
    ...Object.fromEntries(
      campaigns.map((campaign) => [
        mpLink(campaign.slug),
        broadcastsCopy.broadcastPages.mpFieldWords.link(campaign.title),
      ]),
    ),
  };
}

/** A broadcast's merge fields filled in with their own `words` (fieldWords), `{first name}`, to show its words for everyone. */
export function fieldsAsWords(words: Record<string, string>): MailingRecipientValues {
  return {
    values: Object.fromEntries(Object.entries(words).map(([field, word]) => [field, `{${word}}`])),
    meets: [],
  };
}

/**
 * A copy's merge values as its page shows them: for someone with an MP, each
 * link to write to them as its words, `{Link to write to MP: …}`, by
 * `words` (fieldWords), as a link is made with the copy's token as it goes,
 * and only the token's hash is kept.
 */
export function withLinksAsWords(merge: MailingRecipientValues, words: Record<string, string>): MailingRecipientValues {
  if (!merge.meets.includes(HAS_MP)) return merge;
  const links = mpLinksAmong(Object.keys(words)).map((field) => [field, `{${words[field]}}`]);
  return { ...merge, values: { ...merge.values, ...Object.fromEntries(links) } };
}

/** Titles people put before their name, without a full stop: "Dr Jane Smith" has no first name we can use. */
const TITLES = new Set([
  "mr",
  "mrs",
  "ms",
  "miss",
  "mx",
  "dr",
  "prof",
  "professor",
  "sir",
  "rev",
  "revd",
  "reverend",
  "lord",
  "lady",
  "dame",
  "cllr",
  "councillor",
]);

/** One letter or several, each but perhaps the last with a full stop: "J", "J." or "J.R.". */
const INITIALS = /^(\p{L}\.)*\p{L}\.?$/u;

/** A word in one case, as "jane" or "JANE" is: it has letters, and none in the other case. */
function allOneCase(word: string): boolean {
  const lower = word.toLowerCase();
  const upper = word.toUpperCase();
  return lower !== upper && (word === lower || word === upper);
}

/** Each part of a word with its first letter a capital and the rest small, between hyphens and apostrophes: "jean-luc" is "Jean-Luc". */
function capitalised(word: string): string {
  return word
    .split(/([-'’])/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join("");
}

/** Words that make a name an organisation's or a household's, not a person's: "Example Events", "The Smiths". */
const NOT_A_PERSON = new Set([
  "the",
  "events",
  "group",
  "team",
  "society",
  "network",
  "club",
  "association",
  "committee",
  "foundation",
  "institute",
  "university",
  "ltd",
  "limited",
  "inc",
  "pauseai",
]);

/** Two letters with no vowel, as "bd" and "xz" are: initials, typed without full stops. */
const NO_VOWEL_PAIR = /^[b-df-hj-np-tv-xz]{2}$/i;

/**
 * Someone's first name, from the whole name they gave: its first word, in
 * capitals and small letters as a name is written when they typed it all
 * one case ("jane", "JANE"), and as they typed it otherwise ("McKenzie").
 * None, so they get the fallback rather than "Hi Dr", when there's no name;
 * when it's an organisation's or a household's ("The Smiths", "Example
 * Events"); when the name looks like an address or a username: it has an @, an
 * underscore or a digit, or it's one word with a capital after a small
 * letter inside it ("JaneTheGreat"); when the first word has no letter,
 * or anything but letters, hyphens, apostrophes and full stops; or when
 * it's a title or initials: "Dr", "J.R.", two capitals ("AB") or two
 * letters with no vowel ("bd").
 */
export function firstNameOf(name: string | null | undefined): string | undefined {
  const whole = name?.trim();
  if (!whole || /[@_\d]/.test(whole)) return undefined;
  const words = whole.split(/\s+/);
  if (words.some((word) => NOT_A_PERSON.has(word.toLowerCase()))) return undefined;
  const first = words[0];
  if (!/\p{L}/u.test(first) || /[^\p{L}\p{M}'’.-]/u.test(first)) return undefined;
  if (words.length === 1 && /\p{Ll}\p{Lu}/u.test(first)) return undefined;
  const initials = INITIALS.test(first) || /^\p{Lu}{2}$/u.test(first) || NO_VOWEL_PAIR.test(first);
  if (initials || TITLES.has(first.replace(/\.$/, "").toLowerCase())) return undefined;
  return allOneCase(first) ? capitalised(first) : first;
}

/** The condition that someone has a value for a field: for a field about their MP, that they have one. */
export function hasField(field: string): string {
  return isMpField(field) ? HAS_MP : `has:${field}`;
}

/** Someone made up, as a preview shows and a test copy is filled in for: no real supporter's details. */
const FAKE = {
  name: "Jane Smith",
  email: "jane.smith@example.com",
  phone: "+447700900123",
  values: { firstName: "Jane", name: "Jane Smith" },
  mp: { name: "Sam Taylor", constituency: "Exampleton North" },
};

/**
 * A made-up recipient's link to write to their MP in a campaign: a real
 * one's, with a token no copy has, so it opens the campaign's page with
 * nothing filled in (write-links.server.ts).
 */
const exampleLink = (slug: string) => `${site.url}/write/${EXAMPLE_LINK_CODE}/${slug}`;

/** The code a made-up recipient's links carry: shaped as a copy's, and no copy's. */
export const EXAMPLE_LINK_CODE = "A9A9A9A9A9A9A9A9A9A9A9A9";

/** A made-up recipient to preview a broadcast for, and fill a test copy in for. */
export type FakeRecipient = MailingRecipientValues & { name: string; address: string };

/**
 * A made-up recipient meeting just `meets`: each field theirs where they
 * have it, its fallback where they don't, so any mix of fields and
 * conditions can be shown, and nobody's real details are. With an MP, a
 * made-up one, and links to write to them that fill nothing in, as a test
 * copy's links change nothing: one for each of `fields`, the words' own
 * (fieldsIn), that's such a link.
 */
export function fakeRecipient(meets: string[], channel: BroadcastChannel, fields: string[]): FakeRecipient {
  return {
    name: FAKE.name,
    address: byChannel(channel, { email: FAKE.email, text: FAKE.phone }),
    values: {
      ...Object.fromEntries(
        BROADCAST_FIELDS.map((field) => [
          field,
          meets.includes(hasField(field)) ? FAKE.values[field] : broadcastsCopy.broadcastPages.fallbacks[field],
        ]),
      ),
      ...(meets.includes(HAS_MP) && {
        ...politicianValues(READERS_MP, FAKE.mp),
        ...Object.fromEntries(mpLinksAmong(fields).map((field) => [field, exampleLink(mpLinkCampaign(field)!)])),
      }),
    },
    meets,
  };
}

/** The condition that someone wrote to their MP in campaign `slug`. */
export function wroteIn(slug: string): string {
  return `wrote:${slug}`;
}

/** The condition that someone is going to Luma event `id`, past or to come, as the Event filter finds it (GOING_TO in lib/supporters/records.server.ts). */
export function registeredFor(id: string): string {
  return `event:${id}`;
}

/** Who an email to supporters is from, where its replies come back; by Gmail, the account that sends it. */
export const BROADCAST_SENDER = { name: "PauseAI UK", email: "hello@pauseai.uk" };

/** The name a text appears from: the WhatsApp business account's. */
export const TEXT_SENDER_NAME = "PauseAI UK";

/** Who a text is from, on one line: the name, then its number as `country` writes it, a dot between. */
export function textSender(name: string, number: string, country: Country): string {
  return `${name} · ${phoneWords(number, country)}`;
}

/**
 * What a text costs when delivered, in pence: a marketing message to the UK,
 * £0.0458 on Meta's GBP rate card effective 1 October 2026, checked 9
 * November 2026 (the rate cards are linked from
 * https://developers.facebook.com/docs/whatsapp/pricing#rate-cards-and-volume-tiers).
 * Meta may change it on the first of any quarter.
 */
const TEXT_PENCE_EACH = 4.58;

/** When that rate came in, said beside it, as it may have changed since. */
const TEXT_RATE_FROM = new Date("2026-10-01");

/** What `n` texts cost, in words, and the rate it's worked out at and since when. An email's few pennies go unsaid. */
export function textCost(n: number, organisation: Organisation): { about: string; rate: string } {
  const copy = broadcastsCopy.broadcastPages.cost;
  return {
    about: copy.text(((n * TEXT_PENCE_EACH) / 100).toFixed(2)),
    rate: copy.textRate(TEXT_PENCE_EACH, staffDate(TEXT_RATE_FROM, organisation)),
  };
}

/** The most of a broadcast's words its title and a template's row say. */
const FIRST_WORDS = 80;

/** A broadcast's words on one line, its merge fields each as `{label}`. */
function wordsOf(doc: MailingDoc, labels: Record<string, string>): string {
  return doc.content
    .flatMap((block) => [...inlinesOf(block), { type: "hardBreak" as const }])
    .map((node) => {
      if (node.type === "field") return `{${labels[node.attrs.field] ?? node.attrs.field}}`;
      return node.type === "text" ? node.text : " ";
    })
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** `words` cut to FIRST_WORDS, with "…" where they're cut. */
function cut(words: string): string {
  return words.length > FIRST_WORDS ? `${words.slice(0, FIRST_WORDS).trimEnd()}…` : words;
}

/** A broadcast's first words, its merge fields each as `{label}`, for a template's row. */
export function firstWords(doc: MailingDoc, labels: Record<string, string>): string {
  return cut(wordsOf(doc, labels));
}

export type BroadcastScheduleProblem =
  | "unknown-filter"
  | "no-events"
  | "no-recipients"
  | "no-subject"
  | "no-letter"
  | "no-template"
  | "no-words"
  | "no-name"
  | "mp-field-without-mp"
  | "field-edge"
  | "fields-together"
  | "field-twice"
  | "same-words"
  | "versions-same-words"
  | "no-place"
  | "place-words"
  | "no-picture"
  | ButtonProblem
  | "not-connected"
  | "too-slow"
  | "no-time"
  | "time-passed"
  | "end-passed"
  | "after-gone"
  | "no-number"
  | "cannot-send";

/** A broadcast as far as scheduling it goes. */
export type SchedulingBroadcast = {
  channel: BroadcastChannel;
  subject: string;
  /** A text's, which new words are called by as a template. */
  title: string;
  body: MailingDoc;
  dueAt: Date | null;
  /** When it stops if it hasn't all gone, in minutes after its time (sendingStopsAt); none for SENDING_DAYS. */
  finishMinutes: number | null;
  /** A rolling one's days after, what they count from, and its end; none for one that goes once (lib/broadcasts/rolling.ts). */
  rolling: { afterDays: number; afterWhat: string; endsAt: Date | null } | null;
  /** Whether what a rolling one counts from is one its filters still offer (afterChoices). */
  afterOffered: boolean;
  /** How many it goes to: for a rolling one, at once. */
  recipients: number;
  /** Whether it's an event message with no event chosen, so to no one yet. */
  noEvents: boolean;
  /** Whether its filter finds only those with an MP (onlyWithMp), so anyone can see a field about their MP. */
  onlyWithMp: boolean;
  /** The values of its filter the site no longer knows. */
  unknown: string[];
  /** Whether its provider can send from where it's from now (ready, COPY_PROVIDERS): a Gmail only while it's connected. */
  ready: boolean;
  /** How many more what sends it can send today, and each day after; null for no limit. */
  remaining: number | null;
  daily: number | null;
  /** Whether a text has a template chosen, or New template open, so its empty words want writing, not a template choosing. */
  writing: boolean;
  /** Whether a text's template is one WhatsApp has approved: not new words, nor one waiting for its approval. */
  approved: boolean;
  /** Whether a text's new words are, word for word, those of a template WhatsApp has approved (sameWords). */
  sameWords: boolean;
  /** Whether a WhatsApp number is configured for texts to come from. */
  numbered: boolean;
  /** Whether its channel sends yet. */
  sends: boolean;
  /** A text's top, the place its map shows or its picture, and its buttons (text-parts.ts). */
  header: TextHeader | null;
  place: TextPlace | null;
  pictureId: string | null;
  buttons: TextButton[];
  /** A text's second version, as far as scheduling it goes, and who it's for; none for one version. */
  textVersion:
    | (Pick<SchedulingBroadcast, "body" | "approved" | "sameWords" | "header" | "place" | "pictureId" | "buttons"> & {
        condition: string;
      })
    | null;
};

/**
 * Whether someone without an MP would see a field about their MP in `body`:
 * one outside a part only those with an MP get (needsMp()). A text's second
 * version, for those who meet `condition`, is seen only by those with one
 * when that's such a condition; its first, which has no parts, by anyone.
 */
export function mpFieldSeenWithoutMp(body: MailingDoc, condition?: string): boolean {
  if (condition && needsMp(condition)) return false;
  const seen = body.content.filter((block) => block.type !== "onlyFor" || !needsMp(block.attrs.condition));
  return fieldsIn({ type: "doc", content: seen }).some(isMpField);
}

/**
 * WhatsApp's code for why it rejected a template, as stored, in plain words
 * with what to do, as the draft and the email of it say it; a code not
 * listed is given as it is, and none as NONE.
 */
export function rejectionWords(code: string | null): string {
  const words = broadcastsCopy.notifications.templateRejectedWhy;
  return code && Object.hasOwn(words.reasons, code) ? words.reasons[code]! : words.other(code ?? "NONE");
}

/** A text's words as WhatsApp would see them, each field as its name, to compare. */
function wordsToCompare(body: MailingDoc): string {
  const values = Object.fromEntries(fieldsIn(body).map((field) => [field, `{${field}}`]));
  return toText(letterFor(body, { values, meets: [] })).trim();
}

/** A text's words as a template's, its fields as their `words` (fieldWords), for staff to read in an email. */
export function templateWords(body: MailingDoc, words: Record<string, string>): string {
  return toText(letterFor(body, fieldsAsWords(words)));
}

/** Whether `body`, new words, says what one of `templates`' words does already: no new template, so nothing to approve. */
export function sameWords(body: MailingDoc, templates: MailingDoc[]): boolean {
  const words = wordsToCompare(body);
  return templates.some((template) => wordsToCompare(template) === words);
}

/** Stands for each field in a text's words, to find where its fields are: a character nobody types. */
const FIELD_MARK = "\u0001";

/**
 * Where a text's fields fall that WhatsApp rejects as an invalid format
 * (https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review):
 * at the very start or end of its words, two side by side, and one used
 * more than once, as each is a named parameter WhatsApp takes once.
 */
export function misplacedFields(body: MailingDoc): { atEdge: boolean; together: boolean; twice: boolean } {
  const fields = fieldsIn(body);
  const values = Object.fromEntries(fields.map((field) => [field, FIELD_MARK]));
  const words = toText(letterFor(body, { values, meets: [] })).trim();
  return {
    atEdge: words.startsWith(FIELD_MARK) || words.endsWith(FIELD_MARK),
    together: /\u0001\s*\u0001/.test(words),
    // Each field once at most, so as many marks as fields.
    twice: words.split(FIELD_MARK).length - 1 > fields.length,
  };
}

/** Whether two texts would be one template: the same words, top and buttons. */
export function sameTemplate(one: TextTemplateParts, other: TextTemplateParts): boolean {
  return (
    sameWords(one.body, [other.body]) &&
    one.header === other.header &&
    JSON.stringify(inOrder(one.buttons).map((button) => [button.text.trim(), button.url?.trim()])) ===
      JSON.stringify(inOrder(other.buttons).map((button) => [button.text.trim(), button.url?.trim()]))
  );
}

/** What doesn't stop a text's new words going to WhatsApp for approval: its time, or a rolling one's end. */
const LEFT_TILL_SCHEDULING: BroadcastScheduleProblem[] = ["no-time", "time-passed", "end-passed"];

/** What stops a text's new words going for approval: everything that stops it being scheduled but its time. */
export function approvalProblems(problems: BroadcastScheduleProblem[]): BroadcastScheduleProblem[] {
  return problems.filter((problem) => !LEFT_TILL_SCHEDULING.includes(problem));
}

/** What the preview says, under Send test: what there's nothing to test without, and what's wrong with what's written. */
const PREVIEW_PROBLEMS: BroadcastScheduleProblem[] = [
  // An event message's foot names its events, so with none there's no copy to test.
  "no-events",
  "no-subject",
  "no-letter",
  "no-template",
  "no-words",
  "mp-field-without-mp",
];

/** Where the writer says what stops a broadcast being scheduled: Schedule's list, with first, perhaps, to fix what's said above. */
export type ProblemPlaces = {
  approval: BroadcastScheduleProblem[];
  preview: BroadcastScheduleProblem[];
  send: (BroadcastScheduleProblem | "fix-preview")[];
};

/**
 * Where the writer says each of what stops a broadcast being scheduled: each
 * once, in the first place down the page that says it. Under Send for
 * approval, while a text has words to send (`approving`), all that stops
 * that (approvalProblems); otherwise under Send test, what the preview says
 * (PREVIEW_PROBLEMS), while it's `shown`, as it isn't for a text with no
 * template yet; then, by Schedule, the rest, after a line saying to fix
 * what's said above, if anything is.
 */
export function problemPlaces(problems: BroadcastScheduleProblem[], approving: boolean, shown = true): ProblemPlaces {
  const approval = approving ? approvalProblems(problems) : [];
  const preview = approving || !shown ? [] : problems.filter((problem) => PREVIEW_PROBLEMS.includes(problem));
  const above = [...approval, ...preview];
  return {
    approval,
    preview,
    send: [...(above.length > 0 ? ["fix-preview" as const] : []), ...problems.filter((one) => !above.includes(one))],
  };
}

/**
 * What stops a broadcast being scheduled: none, for one that can be. Unlike a
 * mailing to politicians, a field some recipients lack doesn't, as each has
 * a fallback, but for a field about their MP, which has none: one goes only
 * in a part for those with an MP, or in a broadcast whose filter finds only
 * them, as who it goes to is found again when it sends, and anyone found then
 * may have no MP. A text with no words has no template chosen yet. One with
 * new words, or a template WhatsApp hasn't approved yet, can be: scheduling
 * sends new words for approval (scheduleBroadcast), and it goes once
 * they're approved, at its time or after, till its finish. It must have time
 * to all go by its finish, at a day's limit of emails or texts.
 */
export function broadcastScheduleProblems(broadcast: SchedulingBroadcast): BroadcastScheduleProblem[] {
  const { rolling } = broadcast;
  const blank = isBlankMailing(broadcast.body);
  const email = byChannel(broadcast.channel, { email: true, text: false });
  // A text's versions: its own, and its second one, if it has one, each checked alike.
  const versions = email ? [] : [broadcast, ...(broadcast.textVersion ? [broadcast.textVersion] : [])];
  // A version's words not yet approved, which go to WhatsApp as a new template, and where their fields fall.
  const fresh = versions.filter((one) => !isBlankMailing(one.body) && !one.approved);
  const misplaced = fresh.map((one) => misplacedFields(one.body));
  const anyFresh = fresh.length > 0;
  // In the order of the page's sections: who it's to, what's written, who it's from, then WhatsApp's approval, then when.
  const checks: [BroadcastScheduleProblem, boolean][] = [
    ["unknown-filter", broadcast.unknown.length > 0],
    // With no event chosen it goes to no one, which choosing one may mend: said as that alone.
    ["no-events", broadcast.noEvents],
    // A rolling one can start with no one: it reaches people as its filter finds them.
    ["no-recipients", broadcast.recipients === 0 && !broadcast.noEvents && !rolling],
    ["no-subject", email && !broadcast.subject.trim()],
    ["no-letter", email && blank],
    // Empty words: a template to choose, or, with one chosen or New template open, words to write.
    ["no-template", !broadcast.writing && versions.some((one) => isBlankMailing(one.body))],
    ["no-words", broadcast.writing && versions.some((one) => isBlankMailing(one.body))],
    ["no-name", anyFresh && !broadcast.title.trim()],
    [
      "mp-field-without-mp",
      !broadcast.onlyWithMp &&
        (mpFieldSeenWithoutMp(broadcast.body) ||
          Boolean(
            broadcast.textVersion && mpFieldSeenWithoutMp(broadcast.textVersion.body, broadcast.textVersion.condition),
          )),
    ],
    ["field-edge", misplaced.some((one) => one.atEdge)],
    ["fields-together", misplaced.some((one) => one.together)],
    ["field-twice", misplaced.some((one) => one.twice)],
    ["same-words", fresh.some((one) => one.sameWords)],
    // Two versions' new words that are the same, with another top or buttons, would be two templates of the same
    // words, which WhatsApp rejects as a duplicate (template review, "Duplication"); with the same top and buttons
    // they're one template.
    [
      "versions-same-words",
      fresh.length === 2 && sameWords(fresh[0].body, [fresh[1].body]) && !sameTemplate(fresh[0], fresh[1]),
    ],
    ["no-place", versions.some((one) => one.header === "location" && !one.place)],
    // A place with no name or address, which WhatsApp may not take, as its docs don't say (placeWords).
    ["place-words", versions.some((one) => one.header === "location" && one.place && !placeWords(one.place))],
    ["no-picture", versions.some((one) => one.header === "image" && !one.pictureId)],
    ...BUTTON_PROBLEMS.map((problem): [BroadcastScheduleProblem, boolean] => [
      problem,
      versions.some((one) => buttonProblems(one.buttons).includes(problem)),
    ]),
    // A text's provider not ready is its number not set up, said as that (no-number).
    ["not-connected", email && !broadcast.ready],
    // At a day's limit of emails or texts, it must all go before it would stop: each day it has, part days whole.
    [
      "too-slow",
      !rolling &&
        sendingDays(broadcast.recipients, broadcast.remaining, broadcast.daily) >
          Math.ceil((broadcast.finishMinutes ?? MOST_FINISH_MINUTES) / (24 * 60)),
    ],
    ["no-number", !email && !broadcast.numbered],
    // A rolling one has no time: it starts at the next run once it's scheduled. It has an end instead.
    ["no-time", !rolling && !broadcast.dueAt],
    ["time-passed", !rolling && Boolean(broadcast.dueAt) && new Date(broadcast.dueAt!) <= now()],
    ["after-gone", Boolean(rolling) && !broadcast.afterOffered],
    ["end-passed", Boolean(rolling?.endsAt) && new Date(rolling!.endsAt!) <= now()],
    ["cannot-send", !broadcast.sends],
  ];
  return checks.filter(([, fails]) => fails).map(([problem]) => problem);
}
