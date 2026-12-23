import { json, type Fake } from "../fake";
import lumaFuture from "../luma-calendar-future.json";
import lumaPast from "../luma-calendar-past.json";
import lumaGuests from "../luma-guests.json";
import lumaContacts from "../luma-contacts.json";
import { MARCHES, type March } from "@/lib/marches";
import { now } from "@/lib/now";
import { addGuests, addWebhook, flowLuma } from "../flow-luma";
import { wholeLumaEvent, wholeLumaGuest } from "../luma-shapes";

// Luma's API and its event pages, as a fixture build's calendar, guests,
// contacts and tags.

/**
 * Events on the calendar that aren't public, which only the import lists, and
 * the staff events pages mark: a private call to come, whose guests need
 * approval, and a past meeting for members only. Both are tagged, as the
 * rest are, so the import's tagging leaves them be.
 */
const LUMA_HIDDEN_EVENTS = [
  {
    id: "evt-fixture-private-planning",
    url: "https://luma.com/fixture-private-planning",
    name: "Organisers' planning call",
    start_at: "2030-03-20T19:00:00.000Z",
    location_type: "online",
    visibility: "private",
    tags: [{ id: "tag-fixture-online", name: "Online" }],
    require_approval: true,
    access: "manage",
    platform: "luma",
    geo_address_json: null,
    coordinate: null,
  },
  {
    id: "evt-fixture-past-members-meeting",
    url: "https://luma.com/fixture-past-members-meeting",
    name: "Members' meeting",
    start_at: "2026-01-10T18:00:00.000Z",
    location_type: "online",
    visibility: "members-only",
    tags: [{ id: "tag-fixture-online", name: "Online" }],
    access: "manage",
    platform: "luma",
    geo_address_json: null,
    coordinate: null,
  },
];

/**
 * March to Freeze AI's calendar's events, as a key for it lists them
 * (allianceKey()): the march in San Francisco at noon, and a teach-in in New
 * York at 7 PM, each in its own zone. The calendar has no tags.
 */
const ALLIANCE_EVENTS = [
  {
    id: "evt-bIbpR6iCtyjwORE",
    url: "https://luma.com/march-to-freeze-ai",
    name: "March to Freeze AI",
    start_at: "2030-02-13T20:00:00.000Z",
    timezone: "America/Los_Angeles",
    location_type: "offline",
    visibility: "public",
    tags: [],
    access: "manage",
    platform: "luma",
    geo_address_json: {
      address: "Civic Center Plaza, San Francisco",
      city: "San Francisco",
      region: "California",
      country: "United States",
    },
    coordinate: { latitude: 37.7793, longitude: -122.4193 },
  },
  {
    id: "evt-fixture-treaty-teach-in",
    url: "https://luma.com/fixture-treaty-teach-in",
    name: "Treaty teach-in",
    start_at: "2030-01-25T00:00:00.000Z",
    timezone: "America/New_York",
    location_type: "offline",
    visibility: "public",
    tags: [],
    access: "manage",
    platform: "luma",
    geo_address_json: {
      address: "Washington Square, New York",
      city: "New York",
      region: "New York",
      country: "United States",
    },
    coordinate: { latitude: 40.7308, longitude: -73.9973 },
  },
];

/** The key a call to Luma's API is with. */
const keyOf = (init: RequestInit | undefined) => new Headers(init?.headers).get("x-luma-api-key") ?? "";

/**
 * Whether a call lists March to Freeze AI's calendar's events and tags: with a
 * key with "alliance" in it, as its flows paste. Any other lists the fixture
 * calendar's, PauseAI UK's.
 */
const allianceKey = (init: RequestInit | undefined) => /alliance/i.test(keyOf(init));

/**
 * Whose calendar's webhooks a call is about, by its key as calendar/get takes it: PauseAI UK's ("uk") with the
 * fixture's own key or one with "uk" in it, else March to Freeze AI's ("alliance").
 */
const webhookCalendar = (init: RequestInit | undefined) =>
  keyOf(init) === "fixture" || /uk/i.test(keyOf(init)) ? "uk" : "alliance";

/** The fixture's hosts, as Luma's event details list them. */
const LUMA_HOST = {
  jane: { id: "usr-fixture-1", email: "Jane.Fixture@example.com", name: "Jane Fixture", avatar_url: null },
  sam: { id: "usr-fixture-2", email: "sam.fixture@example.com", name: "Sam Fixture", avatar_url: null },
  alex: { id: "usr-fixture-3", email: "alex.fixture@example.com", name: "Alex Fixture", avatar_url: null },
  // A host Luma has no name for.
  noName: { id: "usr-fixture-7", email: "host.fixture@example.com", name: null, avatar_url: null },
};

/** Each event's hosts, where they aren't Alex alone: the London protest's three, Jane, who registered for it too, Sam and one with no name. */
const LUMA_HOSTS: Record<string, object[]> = {
  "evt-fixture-london-protest": [LUMA_HOST.sam, LUMA_HOST.noName, LUMA_HOST.jane],
};

/** A list as Luma pages it: the first `size` entries, then, from cursor "page-2", the rest. */
function pageOf<T>(entries: T[], cursor: string | null, size: number) {
  if (cursor === "page-2") return { entries: entries.slice(size), has_more: false };
  return { entries: entries.slice(0, size), has_more: entries.length > size, next_cursor: "page-2" };
}

/**
 * The questions an event asks those who register, where it asks any: the
 * London protest's, which the fixture's guests answer (luma-guests.json).
 * A postcode and the first line of an address, whose answers the site
 * keeps, and one more, whose answers stay on Luma.
 */
const LUMA_QUESTIONS: Record<string, object[]> = {
  "evt-fixture-london-protest": [
    { id: "q-1", label: "What's your postcode?", question_type: "text", required: false },
    { id: "q-3", label: "First line of your address", question_type: "text", required: false },
    { id: "q-2", label: "Discord handle", question_type: "text", required: false },
  ],
};

export const lumaFake: Fake = ({ hostname, pathname, searchParams }, init, scope) => {
  const flow = flowLuma(scope);
  const flowEvent = flow.events.find((event) => event.id === searchParams.get("event_id"));
  if (hostname === "public-api.luma.com" && pathname === "/v1/calendars/events/list") {
    // lib/server/outside-services/luma-calendar.server.ts asks for past events with
    // "before", upcoming with "after", and keeps the public ones; the import
    // asks for every event, and gets both, and those that aren't public, and
    // the test's own (flow-luma.ts), or its own alone.
    if (searchParams.has("before")) return json({ ...lumaPast, entries: lumaPast.entries.map(wholeLumaEvent) });
    if (searchParams.has("after")) return json({ ...lumaFuture, entries: lumaFuture.entries.map(wholeLumaEvent) });
    // With their guests, which the site doesn't read from a list of events.
    const own = flow.events.map((event) => ({ ...event, access: "manage", platform: "luma" }));
    const calendar = allianceKey(init)
      ? ALLIANCE_EVENTS
      : [...lumaFuture.entries, ...lumaPast.entries, ...LUMA_HIDDEN_EVENTS];
    const fixture = flow.alone ? [] : calendar;
    return json({ entries: [...fixture, ...own].map(wholeLumaEvent), has_more: false });
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/events/guests/list") {
    // A flow's own event's guests; or else the same guests for every event,
    // each guest row's ID made unique to the event, and any more the flow
    // gave it. Those with the status asked for if one is, over two pages:
    // the first three, then the rest.
    const eventId = searchParams.get("event_id") ?? "";
    const status = searchParams.get("approval_status");
    const guests = (
      flowEvent?.guests ?? [
        ...lumaGuests.entries.map((guest) => ({ ...guest, id: `${guest.id}-${eventId}`, api_id: undefined })),
        ...(flow.guests[eventId] ?? []),
      ]
    )
      .map(wholeLumaGuest)
      .filter((guest) => !status || guest.approval_status === status);
    return json(pageOf(guests, searchParams.get("pagination_cursor"), 3));
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/events/guests/get") {
    // One guest of a test's own event, or one it gave a fixture event, by ID; as Luma, not found once they're gone.
    const id = searchParams.get("id");
    const eventId = searchParams.get("event_id") ?? "";
    const guest = (flowEvent?.guests ?? flow.guests[eventId] ?? []).find((one) => one.id === id);
    return guest ? json(wholeLumaGuest(guest)) : new Response('{"message":"Guest not found"}', { status: 404 });
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/events/get") {
    // Any event's details, as far as the site reads them: its guest counts,
    // its hosts and its questions, which Luma gives for an event our
    // calendar manages. A test's own event has the hosts it gives, and asks nothing.
    const status = (guests: number) => ({ guests, tickets: guests });
    const eventId = searchParams.get("event_id") ?? "";
    if (flowEvent)
      return json({
        id: eventId,
        access: "manage",
        require_approval: flowEvent.require_approval,
        hosts: flowEvent.hosts ?? [],
        registration_questions: [],
      });
    return json({
      id: eventId,
      access: "manage",
      require_approval: LUMA_HIDDEN_EVENTS.some((event) => event.id === eventId && event.require_approval),
      hosts: LUMA_HOSTS[eventId] ?? [LUMA_HOST.alex],
      registration_questions: LUMA_QUESTIONS[eventId] ?? [],
      guest_counts: {
        approved: status(1234),
        pending_approval: status(0),
        waitlist: status(0),
        invited: status(5),
        declined: status(12),
        checked_in: status(0),
      },
    });
  }
  if (hostname === "api.lu.ma" && pathname === "/event/get") {
    // Any event as its page on luma.com loads it, as far as the site reads
    // it: what it's called, when it starts and ends, how many are going, and
    // the guests Luma features, with no photo a fixture build would fetch:
    // one with Luma's default, which next/image can't show, one with none,
    // and one with no name. A march's event is called what the march is
    // written to be (MARCHES) with its year after, as Luma's are, and is
    // when it's written to be, so its pages say what's written; any other
    // has an empty name, and is an evening in London. Over either is what the
    // test says its page says (flow-luma.ts).
    const eventId = searchParams.get("event_api_id") ?? "";
    const march = Object.values<March>(MARCHES).find((one) => one.lumaEventId === eventId);
    const evening = {
      name: "",
      start_at: "2026-11-20T18:00:00.000Z",
      end_at: "2026-11-20T21:00:00.000Z",
      timezone: "Europe/London",
    };
    const written = march && {
      name: `${march.name} ${march.dateIso.slice(0, 4)}`,
      start_at: march.startAt,
      end_at: march.endAt,
      timezone: march.timeZone,
    };
    return json({
      event: { ...(written ?? evening), ...flow.pages[eventId] },
      guest_count: 1234,
      featured_guests: [
        { name: "Jane Fixture", avatar_url: "https://cdn.lu.ma/avatars-default/avatar_1.png" },
        { name: "Sam Fixture", avatar_url: null },
        { name: null, avatar_url: null },
      ],
    });
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/calendar/get") {
    // The calendar a key is for: the fixture's own key's, and any key pasted in with "uk" in it, is PauseAI
    // UK's; any other is March to Freeze AI's; and one starting "wrong" is no calendar's, as Luma refuses a key it
    // doesn't know.
    const key = keyOf(init);
    if (key.startsWith("wrong")) return new Response('{"message":"Invalid API key"}', { status: 401 });
    return json({
      calendar:
        key === "fixture" || /uk/i.test(key)
          ? { name: "PauseAI UK", url: "https://luma.com/pauseai" }
          : { name: "March to Freeze AI", url: "https://luma.com/marchtofreezeai" },
    });
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/webhooks/list") {
    // The calendar's webhooks that were made through the API, as Luma lists no other, by the key as calendar/get
    // takes it: PauseAI UK's has its webhook to the site, signed with the fixtures' secret (fixture-env.mjs);
    // March to Freeze AI's has none yet, as a new calendar hasn't. Then those the test made (flow-luma.ts).
    const calendar = webhookCalendar(init);
    const webhook = {
      id: "wh-fixture",
      url: "https://pauseai.uk/api/luma/webhook",
      event_types: ["calendar.person.subscribed", "calendar.person.unsubscribed"],
      status: "active",
      secret: "fixture-luma-webhook-secret",
      created_at: "2026-01-01T00:00:00.000Z",
    };
    const made = flow.webhooks[calendar] ?? [];
    return json({ entries: calendar === "uk" ? [webhook, ...made] : made, has_more: false });
  }
  if (hostname === "public-api.luma.com" && pathname === "/v2/webhooks/create") {
    // A webhook for the key's calendar, which Luma makes a secret for, and lists from now on (flow-luma.ts).
    const { url, event_types } = JSON.parse(String(init!.body)) as { url: string; event_types: string[] };
    return json(addWebhook(scope, webhookCalendar(init), { url, types: event_types }, now().toISOString()));
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/calendars/contacts/list") {
    // The fixture's contacts and the test's own (flow-luma.ts), or the test's own alone.
    const contacts = [...(flow.alone ? [] : lumaContacts.entries), ...flow.contacts];
    return json(pageOf(contacts, searchParams.get("pagination_cursor"), 2));
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/calendars/event-tags/list") {
    // PauseAI UK's calendar's tags; March to Freeze AI's has none.
    if (allianceKey(init)) return json({ entries: [], has_more: false });
    return json({
      entries: [
        { id: "tag-fixture-big-events", name: "Big events", color: "orange" },
        { id: "tag-fixture-online", name: "Online", color: "cranberry" },
        { id: "tag-fixture-london", name: "London", color: "purple" },
        { id: "tag-fixture-manchester", name: "Manchester", color: "red" },
        { id: "tag-fixture-oxford", name: "Oxford", color: "green" },
        { id: "tag-fixture-scotland", name: "Scotland", color: "blue" },
        { id: "tag-fixture-west-of-england", name: "West of England", color: "yellow" },
        { id: "tag-fixture-leicester", name: "Leicester", color: "barney" },
      ],
      has_more: false,
    });
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/calendars/contacts/remove") {
    return json({});
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/calendars/event-tags/apply") {
    const { event_ids } = JSON.parse(String(init!.body)) as { event_ids: string[] };
    return json({ applied_count: event_ids.length, skipped_count: 0 });
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/events/guests/add") {
    // Sign-ups. Luma takes every guest but three: one it skips, as if they'd
    // unsubscribed from the calendar, one that fails the whole call, and one
    // that fails it for the events whose ID has the word in their address,
    // as luma-fails-on-monday@ does for a conference's Monday alone. Those it
    // takes are the test's guests of the event from now on (flow-luma.ts),
    // waiting for approval if the event needs it, so the next import finds them.
    const { event_id, guests, approval_status } = JSON.parse(String(init!.body)) as {
      event_id: string;
      guests: { email: string; name?: string }[];
      approval_status?: "pending_approval";
    };
    const emails = guests.map((guest) => guest.email);
    const failsOn = emails.flatMap((email) => /^luma-fails-on-([a-z]+)/.exec(email)?.[1] ?? []);
    if (emails.some((email) => email.startsWith("luma-fails@")) || failsOn.some((word) => event_id.includes(word))) {
      return new Response('{"message":"Fixture failure"}', { status: 500 });
    }
    const skipped = (email: string) => email.startsWith("luma-skips@");
    const taken = guests.filter((guest) => !skipped(guest.email));
    addGuests(scope, event_id, taken, approval_status ?? "approved", now().toISOString());
    return json({ skipped: emails.filter(skipped).map((email) => ({ email })) });
  }
  if (hostname === "public-api.luma.com" && pathname === "/v1/events/guests/update-status") {
    // A decision on a guest's place. Luma takes every one but a guest's whose ID has "luma-fails" in it.
    const { guest_id } = JSON.parse(String(init!.body)) as { guest_id: string };
    if (guest_id.includes("luma-fails")) return new Response('{"message":"Fixture failure"}', { status: 500 });
    return json({});
  }
  return undefined;
};
