import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { SearchedEvent, StaffEvent } from "@/lib/events/staff-events-list.server";
import { findEvents } from "@/lib/events/list";
import { eventsSearch } from "@/lib/events/list-search";

// Example events for the events page's gallery entries and browser tests:
// two to come, one with a Google Doc and several hosts, one linked to their
// supporter, one not and one with no name, and one with no owner whose guests
// need approval and whose venue only they see; and three past, one private
// and one taken off Luma.

/** The moment the examples are seen at. */
export const exampleEventsNow = new Date("2026-11-02T12:00:00.000Z");

export const exampleStaff = ["jo@pauseai.uk", "joseph@pauseai.uk", "sean@pauseai.uk"];

const event = (id: string, more: Partial<SearchedEvent>): SearchedEvent => ({
  id,
  name: "PauseAI London: Protest at Parliament",
  url: `https://luma.com/${id}`,
  startAt: new Date("2026-11-21T13:00:00.000Z"),
  timeZone: null,
  venue: "Parliament Square",
  city: "London",
  // Online when it has no city.
  locationType: more.city === null ? "meet" : "offline",
  tags: ["Big events", "London"],
  taggedOnline: (more.tags ?? []).includes("Online"),
  calendarTagged: true,
  removed: false,
  visibility: "public",
  requireApproval: false,
  locationVisibility: "public",
  customQuestions: false,
  going: 42,
  owner: "joseph@pauseai.uk",
  doc: null,
  hosts: [{ name: "Jane Smith", supporterId: 12 }],
  hostEmails: ["jane.smith@example.com"],
  ...more,
});

export const exampleEvents: SearchedEvent[] = [
  event("evt-protest", {
    doc: "https://docs.google.com/document/d/example-protest-plan/edit",
    hosts: [
      { name: "Jane Smith", supporterId: 12 },
      { name: "John Smith", supporterId: null },
      { name: "", supporterId: 14 },
    ],
    hostEmails: ["jane.smith@example.com", "john.smith@example.com", "host.with.no.name@example.com"],
  }),
  event("evt-oxford-talk", {
    name: "AI risk talk",
    startAt: new Date("2026-12-02T19:00:00.000Z"),
    venue: "The Oxford Blue",
    city: "Oxford",
    tags: ["Oxford"],
    going: 7,
    owner: null,
    requireApproval: true,
    locationVisibility: "guests-only",
    customQuestions: true,
  }),
  event("evt-training", {
    name: "Lobbying your MP (online training)",
    startAt: new Date("2026-10-29T18:30:00.000Z"),
    venue: null,
    city: null,
    tags: ["Online"],
    visibility: "private",
    going: 18,
    owner: "jo@pauseai.uk",
  }),
  event("evt-social", {
    name: "PauseAI Manchester Social",
    startAt: new Date("2026-10-10T18:00:00.000Z"),
    venue: null,
    city: "Manchester",
    tags: [],
    removed: true,
    going: 0,
    owner: null,
  }),
  event("evt-march", { name: "PauseAI London March", startAt: new Date("2025-02-14T12:00:00.000Z"), going: 130 }),
];

/** The events list's search for a tab, its filters and sort as typed, and the events it finds of the examples. */
export function exampleEventsTab(params: Parameters<typeof eventsSearch>[0] = {}) {
  const { filter, ...search } = eventsSearch(params);
  return { search, found: findEvents(exampleEvents, filter, exampleEventsNow, DEFAULT_ORGANISATION) };
}

/**
 * Example events to come for the lists by owner and by tag: an owner with more
 * than a list shows before its fold, two with no owner, one with no tag, one online with no tags, and
 * a Scotland call for members only, whose guests need approval, in both
 * Scotland's list and Online's.
 */
export const exampleEventsToCome: StaffEvent[] = [
  ...[
    "London pub social",
    "London flyering",
    "Lobby day planning",
    "London film night",
    "London stall",
    "London panel",
  ].map((name, i) =>
    event(`evt-london-${i}`, {
      name,
      startAt: new Date(`2026-11-0${i + 3}T18:00:00.000Z`),
      tags: ["London"],
      going: 10 + i,
      doc: i === 0 ? "https://docs.google.com/document/d/example-social-plan/edit" : null,
      owner: "joseph@pauseai.uk",
    }),
  ),
  event("evt-march-to-come", {
    name: "March on Parliament",
    startAt: new Date("2026-11-21T13:00:00.000Z"),
    going: 120,
  }),
  event("evt-oxford-to-come", {
    name: "AI risk talk",
    startAt: new Date("2026-11-12T19:00:00.000Z"),
    venue: null,
    city: "Oxford",
    tags: ["Oxford"],
    going: 7,
    owner: null,
  }),
  event("evt-scotland-call", {
    name: "Scotland organisers' call",
    startAt: new Date("2026-11-13T19:00:00.000Z"),
    venue: null,
    city: null,
    tags: ["Online", "Scotland"],
    visibility: "members-only",
    requireApproval: true,
    going: 6,
    owner: "jo@pauseai.uk",
  }),
  event("evt-untagged-online", {
    name: "New volunteers' welcome",
    startAt: new Date("2026-11-14T19:00:00.000Z"),
    venue: null,
    city: null,
    tags: [],
    going: 4,
    owner: "jo@pauseai.uk",
  }),
  event("evt-untagged-place", {
    name: "Leeds first meet-up",
    startAt: new Date("2026-11-15T14:00:00.000Z"),
    venue: null,
    city: "Leeds",
    tags: [],
    going: 3,
    owner: null,
  }),
].map(({ hostEmails, ...one }) => {
  void hostEmails;
  return one;
});
