// Every word of the contact preferences page (/contact-preferences) and the emails
// that link to it: how an organisation contacts someone, by email, text or call,
// why, and how to change it. Plain and short: what each choice does, the truth of it, nothing more.
// A form's own phrases are with the form (lib/supporters/forms.ts).
//
// Every organisation's page and emails have these words. A sentence that
// names the organisation is a function of its `name`. What only PauseAI UK
// has, its CiviCRM members and PauseAI Global's emails, is said only on a
// page that shows it (lib/supporters/settings-view.ts).

import type { Reason, Topic, Way } from "@/lib/supporters/contact-permissions";
import { formOf, formWords } from "@/lib/supporters/forms";

/** A date as the page says it: 2 November 2026. */
export function settingsDate(date: Date | null): string {
  return date
    ? date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" })
    : "";
}

// As the staff pages name their lists (supportersCopy.supporters.filters.lists): the newsletter is the
// organisation's Updates, and events, our Luma calendar, is Luma's own emails, its own card.
const topicNames = {
  newsletter: (name: string) => `${name} Updates`,
  events: () => "Luma messages",
  volunteering: () => "Volunteering",
} satisfies Record<Topic, (name: string) => string>;

const wayNames: Record<Way, string> = { email: "Email", text: "Text", call: "Call" };

// What each is, under its name on the page.
const about: Record<Topic, string> = {
  newsletter: "News about our campaigns and events.",
  events: "Event invitations and updates, sent via Luma.",
  volunteering: "More in depth contact from staff and local groups.",
};

// "No bulk emails" set, which the person can lift on the page.
const noBulk = {
  title: "You've turned off bulk email",
  body: (name: string) => `So no ${name} Updates, Volunteering or Luma emails, and no bulk email from PauseAI Global.`,
  button: "Restart emails",
};

// "No bulk emails" as Stop everything set it, which its button undoes in full.
const stopped = {
  title: "You've stopped everything",
  body: (name: string) => `So no emails, texts or calls from ${name}, and no bulk email from PauseAI Global.`,
  button: "Restart all emails, texts and calls",
};

/** A lift's box as the person saw it at `name`, and the button they pressed: what's kept as what they said yes to. */
const pressed =
  (box: { title: string; body: (name: string) => string; button: string }) =>
  (name: string): string =>
    `${box.title}. ${box.body(name)} [${box.button}]`;

/** Where a yes or an opt-out came from, as the page tells the person: the form (lib/supporters/forms.ts), or how they did it. */
const sources: Record<string, string> = {
  ...formWords("when"),
  civicrm: "with PauseAI Global",
  luma: "on Luma",
  "luma-webhook": "in a Luma email",
  "luma-contacts": "on Luma",
  link: "from one of our emails",
  "list-unsubscribe": "from your mail app",
  "postmark-complaint": "by marking our email as spam",
  reply: "by replying to our email",
  staff: "by telling us",
  preferences: "on this page",
  "civicrm-check": "with PauseAI Global",
  whatsapp: "in WhatsApp",
};

const from = (source: string | null): string => sources[source ?? ""] ?? "";

// Why we may contact them about volunteering, as a topic's why says it.
const volunteered = () => "you said you'd like to volunteer.";

export const emailSettingsCopy = {
  // The email with a link to the page, which someone asked for.
  linkEmail: {
    subject: (name: string) => `Set ${name} contact preferences`,
    body: (name: string, link: string, days: number) =>
      `Follow this link to see and change how ${name} contacts you:\n\n${link}\n\nIt works for ${days} days. If you didn't ask for it, you can ignore this email.`,
  },
  // To someone with "No bulk emails" who just ticked a box to hear from us: what happened and how to settle it, once,
  // and nothing more. `where` is where they signed up.
  bulkNotice: {
    subject: (name: string) => `You asked to hear from ${name}`,
    body: (name: string, where: string, link: string, days: number) =>
      `You ticked the box to hear from ${name} on ${where}. But you've asked PauseAI not to send you bulk email, so we won't send you anything yet.\n\nIf you'd like our emails, you can change that here:\n\n${link}\n\nThe link works for ${days} days. If you'd rather not hear from us, do nothing: we won't email you about this again.`,
    where: formWords("where"),
    paper: (where: string, date: string) => `a paper form at ${where} on ${date}`,
  },
  // At the foot of every copy of a broadcast, with its own link to the page, which opens with an Unsubscribe button.
  footer: {
    text: (name: string, link: string) =>
      `You get this because you said ${name} could email you. Unsubscribe or change what we send you: ${link}`,
    html: (name: string, link: string) =>
      `You get this because you said ${name} could email you. <a href="${link}">Unsubscribe or change what we send you</a>.`,
  },
  // Under the foot of every email to supporters, where the organisation's country's law asks for its postal
  // address (`email.postalAddress` in lib/organisations.ts).
  postalAddress: (name: string, address: string) => `⁂ ${name}, ${address}`,
  // At the foot of every copy of an event message, in place of the link: why it came, each event they're going to
  // named, with its page on Luma, where they cancel to stop these.
  goingFooter: {
    // `events` are named as a list; `several` when there's more than one, for "them".
    text: (events: string, several: boolean) =>
      `You got this email because you're going to ${events}. Not coming any more? Cancel on Luma, and we'll stop emailing you about ${several ? "them" : "it"}.`,
    html: (events: string, several: boolean) =>
      `You got this email because you're going to ${events}. Not coming any more? Cancel on Luma, and we'll stop emailing you about ${several ? "them" : "it"}.`,
    // An event in that list, in a plain email: its name, then its page.
    eventText: (name: string, url: string) => `${name} (${url})`,
  },
  // A text's foot, a grey line under its words, the same on every text, so any template can go under any topics. A
  // reply of "stop" to it stops the topics the text went under. WhatsApp takes at most 60 characters.
  textFooter: "Reply STOP to stop these texts",
  // WhatsApp's answer to a reply of "stop", naming what it stopped (textTopics, in a list), with a link to the page
  // for the number.
  stopAnswer: (name: string, topics: string, link: string) =>
    `You won't get any more ${topics} texts from ${name}. To change what we send you: ${link}`,
  textTopics: { newsletter: "newsletter", events: "event", volunteering: "volunteering" } satisfies Record<
    Topic,
    string
  >,
  // Between the last two topics of a list; a comma between the others.
  listAnd: "and",
  // Asking for a link: the first page.
  start: {
    title: "Contact preferences",
    lead: (name: string) => `View and change how ${name} contacts you, by email, text or phone.`,
    label: "Your email address",
    button: "Email me a link",
    also: "Or use the link at the bottom of any email we've sent you.",
    description: (name: string) => `See and change how ${name} contacts you, by emails, texts or phone.`,
  },
  sent: {
    title: "Check your email",
    body: (address: string, days: number) =>
      `If we have ${address} in our records, we've sent you a link to your contact preferences. It works for ${days} days.`,
    again: "Nothing come? Check your spam folder, ask again in a few minutes, or try another email address.",
  },
  // A link that's run out.
  expired: {
    title: "That link has run out",
    body: "For your privacy, links to your contact preferences only work for a while. We can email you a new one.",
    button: "Email me a new link",
    sent: "We've emailed you a new link.",
  },
  settings: {
    title: "Contact preferences",
    // Beside a topic's boxes, as a change of them is saved; as the staff pages' drafts say it.
    saving: "Saving…",
    saved: "Saved",
    // In their place, when saving a change failed: the request never arrived, or the server threw.
    failed: "Not saved. Try again.",
  },
  topics: topicNames,
  // The Luma card's one box, ticked while they're on our Luma calendar.
  lumaBox: "Get them",
  // Under the box once they've unticked it: we've taken them off, and only they can go back on, on Luma. Then a
  // link to our calendar there (site.social.luma) and a full stop.
  lumaOff: { body: "You're off our Luma calendar.", link: "Subscribe again on Luma" },
  about,
  ways: wayNames,
  // What an email's unsubscribe link stops, in a sentence: the organisation's Updates for an email to an Updates
  // list, or Volunteering. Never Luma's own messages, which no link of ours stops.
  inSentence: {
    newsletter: (name: string) => `${name} Updates`,
    volunteering: () => "our volunteering emails",
  },
  // Under a topic, why it's on or off, from its answer.
  why: {
    yes: "Why:",
    // A topic they've given no answer for.
    unasked: "you haven't asked for these.",
    // The "?" beside a topic's name on a phone, which opens why in a bubble.
    ask: "Why?",
    // By the answer's reason, with where it came from and the organisation's `name`. Null for one that's never a
    // topic's why: what holds all email has its own box above the topics (blocked, do-not-email, no-bulk-email),
    // and events, the only topic not-following is for, shows here only for a yes.
    reasons: {
      // A yes on one of our forms, in the form's own words: "you agreed…" is for a source the forms don't list.
      asked: (source: string, from?: string | null) => formOf(from)?.yesToThem ?? `you agreed ${source}.`,
      chose: () => "you turned them on here.",
      // Being on PauseAI Global's volunteering list is saying so when joining, which is how its join form puts them there.
      subscribed: volunteered,
      following: () => "you follow our calendar on Luma.",
      "gave-number": (source: string) => `you gave your number for texts about events ${source}.`,
      "gave-email": (source: string) => `you gave us your email address ${source}.`,
      volunteered,
      member: (_source: string, _from: string | null | undefined, name: string) => `you're a member of ${name}.`,
      unsubscribed: (source: string) => `you unsubscribed ${source}.`,
      declined: (source: string) => `you left the box unticked ${source}.`,
      blocked: null,
      "do-not-email": null,
      "no-bulk-email": null,
      // PauseAI Global's "Do not SMS" and "Do not phone", for a number.
      "do-not-sms": () => "you've asked PauseAI never to text you.",
      "do-not-phone": () => "you've asked PauseAI never to call you.",
      // A number they gave when joining PauseAI, not as a volunteer.
      "not-volunteer": () => "you gave your number when you joined PauseAI, but not to volunteer.",
      "not-following": null,
      // PauseAI Global no longer shares them with us, as they've left or asked it to stop.
      left: () => "PauseAI Global no longer shares your details with us.",
    } satisfies Record<Reason, ((source: string, from: string | null | undefined, name: string) => string) | null>,
  },
  sourceWords: from,
  // What's kept beside a box ticked on the page, as what the person said yes to: the topic as the page shows it, and the box.
  wording: (topic: Topic, way: Way, name: string) => `${topicNames[topic](name)} (${about[topic]}): ${wayNames[way]}`,
  // Each lift's box, and what's kept beside it: the box as they saw it and the button they pressed.
  noBulk: { ...noBulk, wording: pressed(noBulk) },
  stopped: { ...stopped, wording: pressed(stopped) },
  // Under what only PauseAI Global can lift, then a link to its contact page and a full stop.
  onlyGlobal: {
    body: "Only PauseAI Global can change that. Please",
    link: "contact them",
    url: "https://pauseai.info/contact",
  },
  // What a hold on email doesn't stop, for someone with a number.
  numbersStill: "It doesn't stop texts or calls.",
  // PauseAI Global's "Do not SMS" and "Do not phone" on every number of theirs, under each onlyGlobal.
  doNotText: { title: "You've asked PauseAI never to text you" },
  doNotCall: { title: "You've asked PauseAI never to call you" },
  // Both, in one box.
  doNotTextOrCall: { title: "You've asked PauseAI never to text or call you" },
  doNotEmail: { title: "You've asked PauseAI never to email you" },
  blocked: {
    title: "We can't email this address",
    body: "Our emails to it bounced or were marked as spam.",
    // Before our address, as a link to email it.
    ask: "If it works now, email",
  },
  global: {
    title: "PauseAI Global",
    body: "PauseAI Global, the international movement, may email you Critical Alerts when something urgent happens, and other news now and then. To stop one kind, use the unsubscribe link in its emails.",
    // Only while Stop everything is offered, below.
    stopAll: "To stop them all, use “Stop everything” below.",
  },
  stopAll: {
    title: "Stop everything",
    body: (name: string) =>
      `Stops everything from ${name} by email, text or phone, and PauseAI Global's bulk email. We'll still email you about things you do with us, like a link you request.`,
    button: "Stop all emails, texts and calls",
  },
  // The box at the top of the page an email's unsubscribe link opens.
  unsubscribe: {
    title: (topics: string) => `Unsubscribe from ${topics}?`,
    button: "Unsubscribe",
    done: (topics: string) => `You've unsubscribed from ${topics}`,
    // "them" for an organisation's Updates and every other.
    doneBody: () => "You won't get them by email any more.",
    // In place of the button, where they get none of its topics by email already, for whatever reason.
    off: (topics: string) => `You're not subscribed to ${topics}`,
    // Under that, as nothing's changed.
    offBelow: "You can choose what you get below.",
    // After it, where the page shows their choices below.
    below: "You can choose what else you get below.",
  },
  // Under expired's title, on a number's page whose link has run out: there's no address to email a new one to.
  numberExpired: "For your privacy, this link only worked for 30 days. To stop our texts, reply STOP to any of them.",
  // The page from an old email's unsubscribe link: the button still works, the rest doesn't.
  pageExpired: {
    title: "This email is too old to change your other choices",
    body: "For your privacy, an email's link only opens your contact preferences for 30 days. We can email you a new one.",
  },
};
