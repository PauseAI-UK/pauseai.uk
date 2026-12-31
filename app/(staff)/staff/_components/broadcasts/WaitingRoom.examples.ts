// Made-up people in the WhatsApp waiting room, for the gallery and the tests
// (WaitingRoom.gallery.tsx, WaitingRoom.browser.test.tsx): one held, one let
// in by the check, one let in by staff whose link waits, one let in who has
// written again with a question, one dismissed, one who hasn't replied, one
// held whom staff have asked why; and the community's link.
import { waitingRoomCopy } from "@/lib/broadcasts/waiting-room-copy";
import { SITE_ACTOR } from "@/lib/broadcasts/broadcasts";
import type { ChatMessage, CommunityLink, WaitingPerson } from "@/lib/broadcasts/waiting-room.server";

const texts = waitingRoomCopy.texts;
const LINK = "https://chat.whatsapp.com/ExampleInvite";
const at = (minutes: number) => new Date(Date.UTC(2026, 10, 26, 10, minutes));

let ids = 0;
/** A chat, a minute apart: theirs (false), the site's (true), and a staff member's (their email). */
const chat = (...said: [from: boolean | string, body: string | null][]): ChatMessage[] =>
  said.map(([from, body], i) => ({
    id: ++ids,
    at: at(i),
    ours: from !== false,
    kind: body ? null : "voice",
    body,
    sentBy: from === false ? null : from === true ? SITE_ACTOR : from,
    receipt: from === false ? null : { kind: "read" },
  }));

export const exampleLink: CommunityLink = { link: LINK, setBy: "jo@pauseai.uk", setAt: at(0) };

const person = (id: number, more: Partial<WaitingPerson>): WaitingPerson => ({
  id,
  number: "+447700900123",
  profileName: "Jane",
  cameFrom: "parents",
  askedAt: at(0),
  state: "held",
  heldWhy: null,
  decidedBy: null,
  decidedAt: null,
  linkSentAt: null,
  messagedBy: null,
  messagedAt: null,
  dealtBy: null,
  toAnswer: false,
  waitsOnThem: false,
  answerable: false,
  supporterId: null,
  messages: [],
  ...more,
});

export const exampleHeld = person(1, {
  profileName: "Sam",
  number: "+447700900456",
  cameFrom: "footer",
  heldWhy: "It gives no reason for joining.",
  messages: chat(
    [false, "Hi PauseAI UK, I'd like to join (footer)"],
    [true, texts.welcome],
    [false, "hi"],
    [false, null],
    [true, texts.checking],
  ),
});

export const exampleLetIn = person(2, {
  state: "let-in",
  decidedAt: at(3),
  linkSentAt: at(3),
  supporterId: 7,
  messages: chat(
    [false, "Hi PauseAI UK, I'd like to join (parents)"],
    [true, texts.welcome],
    [false, "I'm a mum of two and AI scares me. LS6 1AA"],
    [true, texts.link(LINK)],
  ),
});

export const exampleLetInByStaff = person(3, {
  profileName: "",
  number: "+33612345678",
  cameFrom: null,
  state: "let-in",
  decidedBy: "jo@pauseai.uk",
  decidedAt: at(9),
  supporterId: 8,
  messages: chat([false, "Can I join the WhatsApp group?"], [true, texts.welcome], [false, "Je suis inquiète."]),
});

export const exampleQuestion = person(6, {
  profileName: "Priya",
  number: "+447700900789",
  state: "let-in",
  decidedAt: at(3),
  linkSentAt: at(3),
  supporterId: 9,
  toAnswer: true,
  answerable: true,
  messages: chat(
    [false, "Hi PauseAI UK, I'd like to join (parents)"],
    [true, texts.welcome],
    [false, "I teach computing and want my students to hear about this"],
    [true, texts.link(LINK)],
    [false, "Thanks! Is there a group that meets in Leeds?"],
  ),
});

export const exampleDismissed = person(4, {
  profileName: "Crypto Gains",
  state: "dismissed",
  decidedBy: "jo@pauseai.uk",
  decidedAt: at(5),
  heldWhy: null,
  messages: chat(
    [false, "join (site)"],
    [true, texts.welcome],
    [false, "Investment club, all welcome: https://chat.whatsapp.com/AbC123"],
  ),
});

export const exampleAsked = person(5, {
  state: "asked",
  messages: chat([false, "Hi PauseAI UK, I'd like to join (parents)"], [true, texts.welcome]),
});

export const exampleAskedWhy = person(7, {
  profileName: "Alex",
  number: "+447700900654",
  cameFrom: "london",
  heldWhy: "It gives no reason for joining.",
  dealtBy: "jo@pauseai.uk",
  waitsOnThem: true,
  answerable: true,
  messages: chat(
    [false, "Hi PauseAI UK, I'd like to join (london)"],
    [true, texts.welcome],
    [false, "hi"],
    ["jo@pauseai.uk", "Hi Alex! What brings you to PauseAI UK?"],
  ),
});

/** A number that wrote without answering a text or asking to join, and was answered. */
export const exampleStray = person(8, {
  profileName: "Kim",
  number: "+447700900321",
  cameFrom: null,
  state: "stray",
  dealtBy: "jo@pauseai.uk",
  answerable: true,
  messages: chat(
    [false, "Is the march still on if it rains?"],
    ["jo@pauseai.uk", "Yes, rain or shine! See you there."],
  ),
});

/** A stray number waiting for staff, among those to check. */
export const exampleStrayWaiting = person(9, {
  profileName: "Lee",
  number: "+447700900654",
  cameFrom: null,
  state: "stray",
  toAnswer: true,
  answerable: true,
  messages: chat([false, "Who is this?"]),
});

export const exampleCounts = { held: 2, "let-in": 37, dismissed: 9, asked: 5, stray: 3 };
