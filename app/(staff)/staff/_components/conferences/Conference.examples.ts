import type {
  ConferenceEvent,
  ConferencePage,
  ConferenceSummary,
  EditableConference,
  EventChoice,
} from "@/lib/conferences/records.server";
import type { ConferenceSignup, SignupCounts, SignupsPage, SupporterSignup } from "@/lib/conferences/signups";
import { conferenceCopy } from "@/lib/conferences/copy";
import { reviewHref, type PlaceReview, type WaitingPerson } from "@/lib/conferences/waiting";
import type { NotificationStrip } from "@/lib/notifications/records.server";

// A made-up conference for the conferences' gallery entries and browser
// tests: three days of events over a weekend, one of them a panel whose
// guests need approval, with beds for the nights around them, and the people
// waiting for staff; and one just made, with no events or nights yet.

/** The moment the examples are seen at, before the conference. */
export const exampleConferenceNow = new Date("2027-01-04T12:00:00.000Z");

const event = (id: string, name: string, startAt: string, more: Partial<ConferenceEvent> = {}): ConferenceEvent => ({
  id,
  name,
  url: `https://luma.com/${id}`,
  startAt: new Date(startAt),
  timeZone: null,
  venue: "Friends House",
  city: "London",
  locationType: "offline",
  tags: ["London"],
  taggedOnline: false,
  calendarTagged: true,
  removed: false,
  visibility: "private",
  requireApproval: false,
  locationVisibility: "public",
  customQuestions: false,
  going: 0,
  owner: "jo@pauseai.uk",
  doc: null,
  hosts: [],
  ...more,
});

const exampleConferenceEvents: ConferenceEvent[] = [
  event("evt-saturday", "PauseCon: training and canvassing", "2027-02-27T10:00:00.000Z", { going: 212 }),
  event("evt-sunday", "PauseCon: talks and workshops", "2027-02-28T10:00:00.000Z", { going: 240 }),
  event("evt-panel", "PauseCon: special guest panel", "2027-02-28T18:30:00.000Z", {
    requireApproval: true,
    going: 96,
  }),
];

export const exampleConference: ConferencePage = {
  id: 1,
  slug: "pausecon-2027",
  name: "PauseCon 2027",
  nights: ["2027-02-26", "2027-02-27", "2027-02-28"],
  events: exampleConferenceEvents,
};

/** How its sign-ups stand, for its band. */
export const exampleSignupCounts: SignupCounts = { signedUp: 268, beds: 12 };

/**
 * Its sign-ups, newest first: Tom, just signed up, as the form left him,
 * Luma not having taken him for the Sunday; Jane, whose bed is approved and
 * nights sent; Ali, who asked for no bed and is on the panel's waiting
 * list; Priya, declined a bed and a place; Sam, whose bed is approved
 * and nights still to come; and Lee, who registered on Luma alone and isn't
 * a supporter yet.
 */
const exampleSignups: ConferenceSignup[] = [
  {
    key: "f5",
    supporter: 15,
    signup: 5,
    name: "Tom Brown",
    email: "tom.brown@example.com",
    at: new Date("2027-01-04T11:55:00.000Z"),
    events: {
      "evt-saturday": { from: "form", status: "registered" },
      "evt-sunday": { from: "form", status: "retrying" },
      "evt-panel": { from: "form", status: "pending" },
    },
    bed: "waiting",
    nights: null,
  },
  {
    key: "f4",
    supporter: 14,
    signup: 4,
    name: "Jane Smith",
    email: "jane.smith@example.com",
    at: new Date("2027-01-02T19:02:00.000Z"),
    events: {
      "evt-saturday": { from: "luma", status: "approved" },
      "evt-panel": { from: "luma", status: "pending_approval" },
    },
    bed: "approved",
    nights: ["2027-02-26", "2027-02-27"],
  },
  {
    key: "f3",
    supporter: 13,
    signup: 3,
    name: "Ali Khan",
    email: "ali.khan@example.com",
    at: new Date("2027-01-02T09:30:00.000Z"),
    events: { "evt-sunday": { from: "luma", status: "approved" }, "evt-panel": { from: "luma", status: "waitlist" } },
    bed: null,
    nights: null,
  },
  {
    key: "f2",
    supporter: 12,
    signup: 2,
    name: "Priya Patel",
    email: "priya.patel@example.com",
    at: new Date("2027-01-01T15:10:00.000Z"),
    events: { "evt-panel": { from: "luma", status: "declined" } },
    bed: "declined",
    nights: null,
  },
  {
    key: "f1",
    supporter: 11,
    signup: 1,
    name: "Sam Jones",
    email: "sam.jones@example.com",
    at: new Date("2026-12-30T08:40:00.000Z"),
    events: { "evt-saturday": { from: "luma", status: "approved" } },
    bed: "approved",
    nights: null,
  },
  {
    key: "uusr-lee",
    supporter: null,
    signup: null,
    name: "Lee Chen",
    email: "lee.chen@example.com",
    at: new Date("2026-12-29T18:00:00.000Z"),
    events: { "evt-sunday": { from: "luma", status: "approved" } },
    bed: null,
    nights: null,
  },
];

/** One supporter's sign-ups, newest first: a bed approved with nights sent, and an earlier conference with no bed asked for. */
export const exampleSupporterSignups: SupporterSignup[] = [
  {
    conference: {
      id: 1,
      slug: "pausecon-2027",
      name: "PauseCon 2027",
      events: exampleConferenceEvents.map(({ id, name, startAt }) => ({
        id,
        name,
        startAt,
        url: `https://luma.com/${id}`,
      })),
    },
    at: new Date("2027-01-02T19:02:00.000Z"),
    events: {
      "evt-saturday": { from: "luma", status: "approved" },
      "evt-panel": { from: "form", status: "pending" },
    },
    bed: "approved",
    nights: ["2027-02-26", "2027-02-27"],
  },
  {
    conference: {
      id: 3,
      slug: "pausecon-2026",
      name: "PauseCon 2026",
      events: [
        {
          id: "evt-2026",
          name: "PauseCon 2026",
          startAt: new Date("2026-09-12T10:00:00.000Z"),
          url: "https://luma.com/evt-2026",
        },
      ],
    },
    at: new Date("2026-08-03T10:00:00.000Z"),
    events: { "evt-2026": { from: "luma", status: "approved" } },
    bed: null,
    nights: null,
  },
];

/** One just made: no events, and no beds. */
export const exampleConferenceEmpty: ConferencePage = {
  id: 2,
  slug: "pausecon-2028",
  name: "PauseCon 2028",
  nights: [],
  events: [],
};

/** Its sign-ups as its page has them: the one page of them, newest first. */
export const exampleSignupsPage: SignupsPage = {
  signups: exampleSignups,
  beds: { "2027-02-26": 1, "2027-02-27": 1 },
  approved: 2,
  total: exampleSignups.length,
  sort: { key: "at", dir: "desc" },
  page: 1,
  pages: 1,
  pageSize: 100,
};

/** The conferences as their list has them: one just made, and one with its events and how many are going to each. */
export const exampleConferences: ConferenceSummary[] = [
  {
    id: 2,
    slug: "pausecon-2028",
    name: "PauseCon 2028",
    nights: 0,
    events: [],
    signedUp: 0,
    placesWaiting: 0,
    bedsWaiting: 0,
  },
  {
    id: 1,
    slug: "pausecon-2027",
    name: "PauseCon 2027",
    nights: 3,
    events: exampleConferenceEvents.map(({ id, startAt, going }) => ({ id, startAt, going })),
    signedUp: 268,
    placesWaiting: 2,
    bedsWaiting: 12,
  },
  {
    id: 3,
    slug: "pausecon-2026",
    name: "PauseCon 2026",
    nights: 1,
    events: [{ id: "evt-2026", startAt: new Date("2026-09-19T10:00:00.000Z"), going: 140 }],
    signedUp: 151,
    placesWaiting: 0,
    bedsWaiting: 0,
  },
];

/** The events a conference's form offers: the conference's, and one that isn't. */
export const exampleEventChoices: EventChoice[] = [
  ...exampleConferenceEvents.map(({ id, name, startAt }) => ({ id, name, startAt })),
  { id: "evt-march", name: "March Against AI Extinction", startAt: new Date("2027-04-10T12:00:00.000Z") },
];

/** The conference as its form edits it: two of its nights ticked. */
export const exampleEditableConference: EditableConference = {
  id: exampleConference.id,
  slug: exampleConference.slug,
  name: exampleConference.name,
  nights: ["2027-02-26", "2027-02-27"],
  events: exampleConferenceEvents.map((one) => one.id),
};

/**
 * Registrations waiting at the example conference: a sign-up by the form
 * for the panel and a bed, whose supporter has a history; a Luma user who
 * registered for the panel on Luma alone, new to us and not yet a
 * supporter, who isn't registered for the march; and a sign-up waiting for
 * a bed alone, shown with no big events to come. Jane is going to the march.
 */
export const exampleWaiting: WaitingPerson[] = [
  {
    key: "f1",
    supporter: 1,
    name: "Jane Smith",
    email: "jane.smith@example.com",
    since: new Date("2026-12-28T10:00:00.000Z"),
    events: 4,
    letters: 2,
    member: true,
    firstSeen: new Date("2026-03-14T10:00:00.000Z"),
    lastActive: new Date("2026-12-28T10:00:00.000Z"),
    firstSource: "luma",
    notes: 1,
    places: [
      {
        guest: "gst-jane",
        event: "evt-panel",
        eventName: "PauseCon: special guest panel",
        startAt: new Date("2027-02-28T18:30:00.000Z"),
      },
    ],
    bed: true,
    signup: 1,
    answers: [
      { question: "Why do you want to come to the panel?", answer: "To hear how we win the vote." },
      { question: "Any access needs?", answer: "Step-free access, please." },
    ],
    bigEvents: [
      {
        event: "evt-march",
        eventName: "March Against AI Extinction",
        startAt: new Date("2027-04-10T12:00:00.000Z"),
        status: "approved",
      },
    ],
  },
  {
    key: "uusr-priya",
    supporter: null,
    name: "Priya Patel",
    email: "priya.patel@example.com",
    since: new Date("2026-12-30T09:00:00.000Z"),
    events: 0,
    letters: 0,
    member: false,
    firstSeen: null,
    lastActive: null,
    firstSource: null,
    notes: 0,
    places: [
      {
        guest: "gst-priya",
        event: "evt-panel",
        eventName: "PauseCon: special guest panel",
        startAt: new Date("2027-02-28T18:30:00.000Z"),
      },
    ],
    bed: false,
    signup: null,
    answers: [],
    bigEvents: [
      {
        event: "evt-march",
        eventName: "March Against AI Extinction",
        startAt: new Date("2027-04-10T12:00:00.000Z"),
        status: null,
      },
    ],
  },
  {
    key: "f3",
    supporter: 3,
    name: "Tom Brown",
    email: "tom.brown@example.com",
    since: new Date("2027-01-02T16:30:00.000Z"),
    events: 1,
    letters: 0,
    member: false,
    firstSeen: new Date("2027-01-02T16:30:00.000Z"),
    lastActive: new Date("2027-01-02T16:30:00.000Z"),
    firstSource: "pausecon-london-2027",
    notes: 0,
    places: [],
    bed: true,
    signup: 3,
    answers: [],
    bigEvents: [],
  },
];

/** The review of the example conference's places and beds at Jane, the first of the three waiting. */
export const exampleReview: PlaceReview = {
  queue: exampleWaiting,
  person: exampleWaiting[0],
  position: 1,
  previous: exampleWaiting[2],
  next: exampleWaiting[1],
};

/** The example conference's notification of two people waiting for a place, yours as you made it, in its own words. */
export const exampleWaitingStrip: NotificationStrip = {
  id: 1,
  title: conferenceCopy.waitingNotification.title("PauseCon 2027"),
  detail: conferenceCopy.waitingNotification.detail,
  action: conferenceCopy.waitingNotification.action,
  href: reviewHref(1),
  tone: "blue",
  yours: true,
  count: 2,
  people: [{ email: "sam@pauseai.uk", why: "created" }],
  news: false,
  watch: { about: { conference: 1 }, watching: true },
};
