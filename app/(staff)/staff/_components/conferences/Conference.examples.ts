import type {
  ConferenceEvent,
  ConferencePage,
  ConferenceSummary,
  EditableConference,
  EventChoice,
} from "@/lib/conferences/records.server";

// A made-up conference for the conferences' gallery entries and browser
// tests: three days of events over a weekend, one of them a panel whose
// guests need approval, with beds for the nights around them; and one just
// made, with no events or nights yet.

/** The moment the examples are seen at, before the conference. */
export const exampleConferenceNow = new Date("2027-01-04T12:00:00.000Z");

const event = (id: string, name: string, startAt: string, more: Partial<ConferenceEvent> = {}): ConferenceEvent => ({
  id,
  name,
  url: `https://luma.com/${id}`,
  startAt: new Date(startAt),
  city: "London",
  locationType: "offline",
  tags: ["London"],
  removed: false,
  visibility: "private",
  requireApproval: false,
  going: 0,
  owner: "jo@pauseai.uk",
  doc: null,
  hosts: [],
  pending: 0,
  ...more,
});

const exampleConferenceEvents: ConferenceEvent[] = [
  event("evt-saturday", "PauseCon: training and canvassing", "2027-02-27T10:00:00.000Z", { going: 212 }),
  event("evt-sunday", "PauseCon: talks and workshops", "2027-02-28T10:00:00.000Z", { going: 240 }),
  event("evt-panel", "PauseCon: special guest panel", "2027-02-28T18:30:00.000Z", {
    requireApproval: true,
    going: 96,
    pending: 31,
  }),
];

export const exampleConference: ConferencePage = {
  id: 1,
  slug: "pausecon-2027",
  name: "PauseCon 2027",
  nights: ["2027-02-26", "2027-02-27", "2027-02-28"],
  events: exampleConferenceEvents,
  going: 268,
  pending: 31,
};

/** One just made: no events, and no beds. */
export const exampleConferenceEmpty: ConferencePage = {
  id: 2,
  slug: "pausecon-2028",
  name: "PauseCon 2028",
  nights: [],
  events: [],
  going: 0,
  pending: 0,
};

/** The conferences as their list has them: one just made, and one with its events and how many are going to each. */
export const exampleConferences: ConferenceSummary[] = [
  { slug: "pausecon-2028", name: "PauseCon 2028", nights: 0, going: 0, events: [] },
  {
    slug: "pausecon-2027",
    name: "PauseCon 2027",
    nights: 3,
    going: 268,
    events: exampleConferenceEvents.map(({ id, startAt, going }) => ({ id, startAt, going })),
  },
];

/** The events a conference's form offers: the conference's, and one that isn't. */
export const exampleEventChoices: EventChoice[] = [
  ...exampleConferenceEvents.map(({ id, name, startAt }) => ({ id, name, startAt })),
  { id: "evt-march", name: "March Against AI Extinction", startAt: new Date("2027-04-10T12:00:00.000Z") },
];

/** The conference as its form edits it: two of its nights ticked. */
export const exampleEditableConference: EditableConference = {
  slug: exampleConference.slug,
  name: exampleConference.name,
  nights: ["2027-02-26", "2027-02-27"],
  events: exampleConferenceEvents.map((one) => one.id),
};
