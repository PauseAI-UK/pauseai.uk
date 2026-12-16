// Whether we may contact an address or a phone number about each topic, by
// each way, and why: the answer the supporter pages show, the list filters
// on and the staff home counts. The rules are the consent_answers and
// consent_stops views (netlify/database/migrations/0145_consents_as_views.sql),
// and lib/supporters/permissions-for.server.ts reads them.
import { notValue, valuesOf, type ParamValue } from "@/lib/list-params";

/**
 * What we'd reach someone at: an email address, or a phone number. A
 * supporter is linked to each of their records by one of these too
 * (supporter_links.matched_by).
 */
export const CHANNELS = ["email", "phone"] as const;
export type Channel = (typeof CHANNELS)[number];

/** How we'd reach someone: by email, or at a number by text (WhatsApp too) or a call. */
export const WAYS = ["email", "text", "call"] as const;
export type Way = (typeof WAYS)[number];

/** The channel a way reaches someone at. */
export function channelOf(way: Way): Channel {
  return way === "email" ? "email" : "phone";
}

/** What we'd send someone: the UK newsletter, which includes events; events only; or volunteering. */
export const TOPICS = ["newsletter", "events", "volunteering"] as const;
export type Topic = (typeof TOPICS)[number];

/** A consent: a topic, by a way. */
export type Consent = { topic: Topic; way: Way };

/**
 * The ways each topic goes by: a call only ever about volunteering, as a
 * newsletter or an event isn't one. The consent views write them out too,
 * which netlify/database/consent-views.test.ts compares with these.
 */
const TOPIC_WAYS = {
  newsletter: ["email", "text"],
  events: ["email", "text"],
  volunteering: ["email", "text", "call"],
} as const satisfies Record<Topic, readonly Way[]>;

/** Every consent, a topic at a time, in the order the pages show them. */
export const CONSENTS: Consent[] = TOPICS.flatMap((topic) => TOPIC_WAYS[topic].map((way) => ({ topic, way })));

/** Whether a topic goes by a way. */
export function hasWay(topic: Topic, way: Way): boolean {
  return (TOPIC_WAYS[topic] as readonly Way[]).includes(way);
}

/** A consent's key, "<way>:<topic>", as a filter's value starts and the copy names it. */
export function consentKey({ topic, way }: Consent): `${Way}:${Topic}` {
  return `${way}:${topic}`;
}

/** Our answer for an address about a consent: we'd contact them, or we wouldn't. */
export type Send = "yes" | "no";

/** Why we may or may not contact someone about a consent; the migration says what each means. */
export const REASONS = [
  "asked",
  "chose",
  "member",
  "subscribed",
  "following",
  "gave-number",
  "gave-email",
  "volunteered",
  "blocked",
  "do-not-email",
  "no-bulk-email",
  "do-not-sms",
  "do-not-phone",
  "unsubscribed",
  "declined",
  "not-volunteer",
  "not-following",
  "left",
] as const;
export type Reason = (typeof REASONS)[number];

/**
 * What the Consent filter finds: an answer for one consent, any answer, a
 * yes (`send`), or one reason.
 */
export type ContactState = Consent & { send?: "yes"; reason?: Reason };

/**
 * A state from its form value: "<way>:<topic>" for any answer,
 * "<way>:<topic>:yes" for a yes, "<way>:<topic>:<reason>" for one reason.
 */
export function contactState(value: string): ContactState | undefined {
  const [way, topic, last, ...rest] = value.split(":");
  if (rest.length > 0 || !(WAYS as readonly string[]).includes(way)) return undefined;
  if (!(TOPICS as readonly string[]).includes(topic)) return undefined;
  const state = { way: way as Way, topic: topic as Topic };
  if (last === undefined) return state;
  if (last === "yes") return { ...state, send: last };
  return (REASONS as readonly string[]).includes(last) ? { ...state, reason: last as Reason } : undefined;
}

/**
 * The Consent filter's values that leave people out, each marked: those
 * with a yes to any of them aren't found.
 */
export function consentLeftOut(contact: ParamValue | undefined): string[] {
  return valuesOf(contact).filter((value) => notValue(value).not);
}

/** A state's form value, which contactState reads back. */
export function stateValue(state: ContactState): string {
  return [state.way, state.topic, state.send ?? state.reason].filter(Boolean).join(":");
}

/**
 * What staff send to, each list the topics a yes to any of puts someone on
 * it, and, for one that's another list and more, which (`adds`):
 *
 * - `updates`, PauseAI UK Updates, a yes to the newsletter;
 * - `updates-luma`, PauseAI UK Updates including Luma, Updates and a yes to
 *   events too (being on our Luma calendar, and the numbers that go with it);
 * - `updates-events`, an organisation's one list of its news, a yes to the
 *   newsletter or events, as AI Treaty Now's Updates is;
 * - `volunteering`, a yes to volunteering.
 *
 * An organisation's entry lists those it has (ConsentSettings).
 */
const LIST_KINDS = {
  updates: { topics: ["newsletter"], adds: null },
  "updates-luma": { topics: ["newsletter", "events"], adds: "updates" },
  "updates-events": { topics: ["newsletter", "events"], adds: null },
  volunteering: { topics: ["volunteering"], adds: null },
} as const satisfies Record<string, { topics: readonly Topic[]; adds: string | null }>;

export type List = keyof typeof LIST_KINDS;

/** Every list any organisation can have, in LIST_KINDS' order. */
export const LISTS = Object.keys(LIST_KINDS) as List[];

/** A list that's another list and more, so a person's page names it for what it adds (LIST_KINDS' `adds`). */
export type AddingList = { [L in List]: (typeof LIST_KINDS)[L]["adds"] extends null ? never : L }[List];

/** The topics a yes to any of puts someone on a list. */
export function listTopics(list: List): readonly Topic[] {
  return LIST_KINDS[list].topics;
}

/** The list a list is and more, if it's one (LIST_KINDS' `adds`). */
export function addsTo(list: List): List | null {
  return LIST_KINDS[list].adds;
}

/** Whether a list is another and more, so a person's page names it for what it adds. */
export function isAddingList(list: List): list is AddingList {
  return addsTo(list) !== null;
}

/**
 * What an organisation asks about and sends: the ways it uses for each topic,
 * of those the topic goes by, none for a topic it doesn't; the lists it
 * has, in the order its pages show them, each list a list it `adds` to is
 * among; and whether its people's answers include PauseAI Global's, read
 * from Global's CiviCRM, which only Global can change and which tell it of
 * a stop (`withGlobal`), as PauseAI UK's do, its people hearing from
 * Global too.
 */
export type ConsentSettings = {
  ways: { [T in Topic]: readonly (typeof TOPIC_WAYS)[T][number][] };
  lists: readonly [List, ...List[]];
  withGlobal: boolean;
};

/** Whether an organisation uses a topic by a way. */
export function usesWay(consent: ConsentSettings, topic: Topic, way: Way): boolean {
  return (consent.ways[topic] as readonly Way[]).includes(way);
}

/** Every consent an organisation uses, a topic at a time, in CONSENTS' order. */
export function consentsOf(consent: ConsentSettings): Consent[] {
  return CONSENTS.filter(({ topic, way }) => usesWay(consent, topic, way));
}

/** An organisation's lists that go by a way. */
export function listsBy(way: Way, consent: ConsentSettings): List[] {
  return consent.lists.filter((list) => listTopics(list).some((topic) => usesWay(consent, topic, way)));
}

/** Whether a list's topics are `topics`, in any order. */
function hasTopics(list: List, topics: readonly Topic[]): boolean {
  return listTopics(list).length === topics.length && listTopics(list).every((t) => topics.includes(t));
}

/** A list of any organisation's whose topics are `topics`, if one's are: its form value is theirs too (listValue). */
export function anyListOf(topics: readonly Topic[]): List | undefined {
  return LISTS.find((list) => hasTopics(list, topics));
}

/** An organisation's list whose topics are `topics`, if one's are. */
export function listOf(topics: readonly Topic[], consent: ConsentSettings): List | undefined {
  return consent.lists.find((list) => hasTopics(list, topics));
}

/**
 * An organisation's list that covers `topics`: theirs, or for a mix that's
 * no list, as a broadcast from before the lists may have, the one with most
 * of them, the first of those that tie.
 */
export function listFor(topics: readonly Topic[], consent: ConsentSettings): List {
  const covers = (list: List) => listTopics(list).filter((topic) => topics.includes(topic)).length;
  return listOf(topics, consent) ?? consent.lists.reduce((best, list) => (covers(list) > covers(best) ? list : best));
}

/**
 * A list's answer for each way and address or number, of the ways the
 * organisation uses: a yes to any of its topics, else its first topic's
 * answer, else a no to another for a reason other than never following our
 * Luma calendar, which says what stopped it. For a list that adds to
 * another, only where it says more than that one's answers: a yes where
 * the other has none, and a no where the other has no answer at all.
 */
export function listAnswers(
  list: List,
  permissions: readonly ContactPermission[],
  consent: ConsentSettings,
): ContactPermission[] {
  const topics = listTopics(list);
  const own = permissions.filter((p) => topics.includes(p.topic) && usesWay(consent, p.topic, p.way));
  const picked = own.flatMap((p) => {
    const same = own.filter((n) => n.way === p.way && n.address === p.address);
    const first = same.find((n) => n.send === "yes") ?? same.find((n) => n.topic === topics[0]);
    const answer = first ?? same.find((n) => n.reason !== "not-following");
    return answer === p ? [p] : [];
  });
  const base = addsTo(list);
  if (base === null) return picked;
  const under = listAnswers(base, permissions, consent);
  const baseSays = (p: ContactPermission, yes: boolean) =>
    under.some((n) => n.way === p.way && n.address === p.address && (!yes || n.send === "yes"));
  return picked.filter((p) => (p.send === "yes" ? !baseSays(p, true) : !baseSays(p, false)));
}

/**
 * Each of an organisation's lists someone's on, as the pages show them,
 * with the ways it reaches them, in its lists' and WAYS' order: a list that
 * adds to another only where it reaches them and that one doesn't
 * (listAnswers).
 */
export function listsOn(
  permissions: readonly ContactPermission[],
  consent: ConsentSettings,
): { list: List; ways: Way[] }[] {
  return consent.lists.flatMap((list) => {
    const yes = listAnswers(list, permissions, consent).filter((p) => p.send === "yes");
    const ways = WAYS.filter((way) => yes.some((p) => p.way === way));
    return ways.length > 0 ? [{ list, ways }] : [];
  });
}

/**
 * What an email's unsubscribe link stops, from the topics its copy went
 * under: the newsletter for one to any Updates list, which stops events by
 * email too and leaves Luma's own calendar alone, and for an event message,
 * which went under none; else what it went under, Volunteering.
 */
export function unsubscribeTopics(topics: readonly Topic[]): Topic[] {
  const updates = topics.length === 0 || topics.some((topic) => topic === "newsletter" || topic === "events");
  return updates ? ["newsletter"] : [...topics];
}

/** A list's form value by a way: a yes to each of its topics that goes by it, joined by spaces. */
export function listValue(list: List, way: Way): string {
  return listTopics(list)
    .filter((topic) => hasWay(topic, way))
    .map((topic) => stateValue({ way, topic, send: "yes" }))
    .join(" ");
}

/** The states of form values, each one state or a list's several (listValue()); those it can't read left out. */
export function contactStates(values: readonly string[]): ContactState[] {
  return values.flatMap((value) => value.split(" ")).flatMap((value) => contactState(value) ?? []);
}

/** Whether we may contact `address` by `way` about `topic`, why, since when, and which source told us. */
export type ContactPermission = Consent & {
  channel: Channel;
  /** An email address, or a phone number in international format. */
  address: string;
  send: Send;
  reason: Reason;
  at: Date | null;
  /** A form, `member`, `luma`, `civicrm`, or the source of the block or opt-out. */
  source: string | null;
};
