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
 * What staff send to: PauseAI UK Updates, a yes to the newsletter; PauseAI
 * Updates including Luma, a yes to the newsletter or events (being on our
 * Luma calendar, and the numbers that go with it); and Volunteering.
 */
export const LISTS = ["updates", "updates-luma", "volunteering"] as const;
export type List = (typeof LISTS)[number];

/** The topics a yes to any of puts someone on each list. */
export const LIST_TOPICS: Record<List, Topic[]> = {
  updates: ["newsletter"],
  "updates-luma": ["newsletter", "events"],
  volunteering: ["volunteering"],
};

/** The lists that go by a way: by call, only Volunteering. */
export function listsBy(way: Way): List[] {
  return LISTS.filter((list) => LIST_TOPICS[list].some((topic) => hasWay(topic, way)));
}

/** The list whose topics are `topics`, if one's are. */
export function listOf(topics: readonly Topic[]): List | undefined {
  return LISTS.find(
    (list) => LIST_TOPICS[list].length === topics.length && LIST_TOPICS[list].every((t) => topics.includes(t)),
  );
}

/**
 * The list that covers `topics`: theirs, or for a mix that's no list, as a
 * broadcast from before the lists may have, the one it mostly went to.
 */
export function listFor(topics: readonly Topic[]): List {
  if (topics.includes("events")) return "updates-luma";
  return listOf(topics) ?? (topics.includes("newsletter") ? "updates" : "volunteering");
}

/**
 * The answers that put someone on PauseAI UK Updates inc. Luma but not on
 * PauseAI UK Updates: a yes to `events` by a way and address with no yes to
 * `newsletter` by it. Elsewhere inc. Luma says no more than Updates does, so
 * the pages show it only for these.
 */
export function lumaOnly(permissions: readonly ContactPermission[]): ContactPermission[] {
  const updates = (p: ContactPermission) =>
    permissions.some((n) => n.topic === "newsletter" && n.send === "yes" && n.way === p.way && n.address === p.address);
  return permissions.filter((p) => p.topic === "events" && p.send === "yes" && !updates(p));
}

/**
 * Each list someone's on, as the pages show them, with the ways it reaches
 * them, in LISTS' and WAYS' order: inc. Luma only where Luma alone does
 * (lumaOnly), as everyone on Updates is on it too.
 */
export function listsOn(permissions: readonly ContactPermission[]): { list: List; ways: Way[] }[] {
  const yes = (topic: Topic) => permissions.filter((p) => p.topic === topic && p.send === "yes");
  const answers: Record<List, ContactPermission[]> = {
    updates: yes("newsletter"),
    "updates-luma": lumaOnly(permissions),
    volunteering: yes("volunteering"),
  };
  return LISTS.flatMap((list) => {
    const ways = WAYS.filter((way) => answers[list].some((p) => p.way === way));
    return ways.length > 0 ? [{ list, ways }] : [];
  });
}

/**
 * What an email's unsubscribe link stops, from the topics its copy went
 * under: PauseAI UK Updates for one to either Updates list, which leaves Luma's
 * own calendar alone, and for an event message, which went under none; else
 * what it went under, Volunteering.
 */
export function unsubscribeTopics(topics: readonly Topic[]): Topic[] {
  const updates = topics.length === 0 || topics.some((topic) => topic === "newsletter" || topic === "events");
  return updates ? ["newsletter"] : [...topics];
}

/** A list's form value by a way: a yes to each of its topics that goes by it, joined by spaces. */
export function listValue(list: List, way: Way): string {
  return LIST_TOPICS[list]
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
