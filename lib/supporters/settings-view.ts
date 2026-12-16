import type { SpamReason } from "@/lib/content/spam-check";
import type { FormResult } from "@/lib/form-result";
import {
  isAddingList,
  listTopics,
  usesWay,
  type ConsentSettings,
  type ContactPermission,
  type Reason,
  type Topic,
  type Way,
} from "./contact-permissions";

// What the contact preferences page shows for an address: a card for each of
// the organisation's lists, such as PauseAI UK's Updates and Volunteering,
// with a box for each way it uses, ticked where we'd send it; why; whether
// Luma's own emails go to it; and what holds all of the address's email,
// which only that can lift, or nobody here can.

/** How long a link to the page asked for, or sent after a sign-up, works. */
export const LINK_DAYS = 7;

/**
 * What stops every email of ours to the address: "No bulk emails", which the
 * person can lift on the page; "Do not email", which only PauseAI Global
 * can; or the address blocked, as our emails to it bounced or were marked
 * as spam. `everything`, it's what Stop everything set, which Restart
 * undoes in full, texts and calls too.
 */
export type SettingsHold = {
  kind: "no-bulk" | "do-not-email" | "blocked";
  at: Date | null;
  source: string | null;
  everything: boolean;
};

/**
 * The address, its owner's numbers, every answer for each, and whether the
 * address is on our Luma calendar, so Luma's own emails go to it.
 */
export type SettingsView = {
  address: string;
  numbers: string[];
  answers: ContactPermission[];
  hold: SettingsHold | null;
  onLuma: boolean;
};

/** What asking for a link to the page answers: the address it was asked for, or why the spam check refused it. */
export type LinkAsked = FormResult<SpamReason, { sent: string }>;

/** What a change on the page answers: the page afresh, or that its link has run out. */
export type SettingsChanged = FormResult<"link-expired", { view: SettingsView }>;

/**
 * What an email's unsubscribe button answers: whether it opted anything
 * out, and the page afresh, or null for one whose link has run out, as the
 * button works however old the email.
 */
export type Unsubscribed = { ok: true; done: boolean; view: SettingsView | null };

/** Whether a page is for a number alone, opened by the link a stop's answer gave it, rather than an email address. */
export const isNumber = (address: string): boolean => address.startsWith("+");

/** A box changed on the page: on is a yes, off an opt-out; Luma's, `events` by email, off takes them off our calendar. */
export type SettingsChoice = { topic: Topic; way: Way; on: boolean };

/**
 * The topics the page has a card of, each with its boxes: one for each of
 * the organisation's lists but one that's another list and more, by the
 * list's first topic: at PauseAI UK, Updates, the newsletter, and
 * Volunteering; at AI Treaty Now, its Updates.
 */
export function settingsCards(consent: ConsentSettings): Topic[] {
  return consent.lists.filter((list) => !isAddingList(list)).map((list) => listTopics(list)[0]);
}

/**
 * Whether the page has a card of Luma's own emails, for someone on its Luma
 * calendar: where the organisation emails about events, and no card's list
 * has them, as PauseAI UK's Updates hasn't. Where one has, as AI Treaty
 * Now's has, that card is them.
 */
export function hasLumaCard(consent: ConsentSettings): boolean {
  const carded = consent.lists.filter((list) => !isAddingList(list)).flatMap(listTopics);
  return usesWay(consent, "events", "email") && !carded.includes("events");
}

/** The box for Luma's own emails, in a form: whether the address stays on our calendar. */
export const LUMA_CHOICE = "luma";

/**
 * Sent with the form whenever the page drew that box, so it being unticked
 * can be told from it not being there: a page opened before they joined the
 * calendar has none, and saving it must leave them on.
 */
export const LUMA_OFFERED = "luma-offered";

/** What each reason for a no by email holds, if it holds every email to the address; null for one that doesn't. */
const HOLDS = {
  blocked: "blocked",
  "do-not-email": "do-not-email",
  "no-bulk-email": "no-bulk",
  asked: null,
  chose: null,
  member: null,
  subscribed: null,
  following: null,
  "gave-number": null,
  "gave-email": null,
  volunteered: null,
  "do-not-sms": null,
  "do-not-phone": null,
  unsubscribed: null,
  declined: null,
  "not-volunteer": null,
  "not-following": null,
  left: null,
} satisfies Record<Reason, SettingsHold["kind"] | null>;

/** What holds every email to the address, from its answers: each topic's says so, as it stops them all. */
export function hold(answers: ContactPermission[]): SettingsHold | null {
  const held = answers.find((a) => a.way === "email" && HOLDS[a.reason]);
  return held ? { kind: HOLDS[held.reason]!, at: held.at, source: held.source, everything: false } : null;
}

/** What PauseAI Global's CiviCRM says stops a way to a number, which only Global can lift. */
const NUMBER_HOLDS = { text: "do-not-sms", call: "do-not-phone" } as const;

/**
 * The ways, texts or calls, that PauseAI Global stops to every one of the
 * owner's numbers ("Do not SMS", "Do not phone"): their boxes can't be
 * ticked, as a yes wouldn't send anything.
 */
export function numberHolds(view: Pick<SettingsView, "numbers" | "answers">): ("text" | "call")[] {
  return (["text", "call"] as const).filter(
    (way) =>
      view.numbers.length > 0 &&
      view.numbers.every((number) =>
        view.answers.some((a) => a.address === number && a.way === way && a.reason === NUMBER_HOLDS[way]),
      ),
  );
}

/** A box: the way, ticked or not, and whether it can be changed here. */
export type SettingsBox = { way: Way; on: boolean; locked: boolean };

/** A topic as the page shows it: its boxes, and the answer that says why it's on or off, if any does. */
export type SettingsTopic = { topic: Topic; boxes: SettingsBox[]; why: ContactPermission | null };

/** A box's name in a form: its topic and way. */
export const choiceKey = (topic: Topic, way: Way): string => `${topic}:${way}`;

/**
 * A topic's answers as the page counts them: `volunteering`'s own; for
 * PauseAI UK Updates, `newsletter`'s, or `events`' where that's a yes and
 * `newsletter`'s isn't, as either puts them on PauseAI UK Updates including
 * Luma, which we send them.
 */
export function topicAnswers(view: Pick<SettingsView, "answers">, topic: Topic): ContactPermission[] {
  const own = view.answers.filter((a) => a.topic === topic);
  if (topic !== "newsletter") return own;
  const luma = view.answers.filter((a) => a.topic === "events" && a.send === "yes");
  const same = (a: ContactPermission) => (b: ContactPermission) => a.way === b.way && a.address === b.address;
  return [
    ...own.map((a) => (a.send === "yes" ? a : (luma.find(same(a)) ?? a))),
    ...luma.filter((a) => !own.some(same(a))),
  ];
}

/**
 * Each of the organisation's cards (settingsCards()), with a box for email,
 * but on a number's page, and for texts and calls where the organisation
 * uses them for the topic and the owner has a number: ticked where any
 * number says yes. Email can't be changed
 * while all its email is held, nor texts or calls while PauseAI Global
 * stops them (numberHolds). Why is the email's answer, or else a number's
 * yes, or else the email's no; on a number's page, which has no email, its
 * text's no, or else its call's.
 */
export function settingsTopics(view: SettingsView, consent: ConsentSettings): SettingsTopic[] {
  const stopped: Way[] = numberHolds(view);
  const forNumber = isNumber(view.address);
  return settingsCards(consent).map((topic) => {
    const own = topicAnswers(view, topic);
    const ways: Way[] = [
      ...(forNumber ? [] : (["email"] as const)),
      ...(view.numbers.length ? (["text", "call"] as const) : []),
    ];
    const boxes = ways
      .filter((way) => usesWay(consent, topic, way))
      .map((way) => ({
        way,
        on: own.some((a) => a.way === way && a.send === "yes"),
        // Stop everything stops every text and call too, till Restart.
        locked: way === "email" ? view.hold !== null : stopped.includes(way) || Boolean(view.hold?.everything),
      }));
    const email = forNumber
      ? (own.find((a) => a.way === "text") ?? own[0])
      : own.find((a) => a.way === "email" && !HOLDS[a.reason]);
    const why = email?.send === "yes" ? email : (own.find((a) => a.send === "yes") ?? email ?? null);
    return { topic, boxes, why };
  });
}
