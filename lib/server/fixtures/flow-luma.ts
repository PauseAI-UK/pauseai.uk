// A test's own part of the fake Luma calendar: events of its own, with their
// guests, more guests for the fixture's events, and contacts who follow the
// calendar; beside the fixture's calendar, or `alone`, in its place. The fake
// Luma (fakes/luma.ts) lists them to the import, so they reach the database
// as production's do: through the import, which links each guest to a
// supporter. And whom the fake is asked to add as a guest, as a form does, is
// kept there too, so the next import finds them, as it would on Luma. So is
// a webhook the fake is asked to make, which it then lists.
//
// A storyboard flow's is a file, LUMA_DIR/<scope>.json, its database's name,
// as flows run at once against one server and each sees only its own; a
// Vitest process's is in memory. giveLuma writes either.
//
// Node's fs is loaded when it's used, not imported: the gallery's browser
// tests bundle the fake Luma (through components/events/GroupEvents.tsx),
// where there's no fs, and no flow.

/** A guest of an event, as Luma's API lists one: who registered, under which address, and when. */
export type FlowLumaGuest = {
  id: string;
  user_id: string;
  user_email: string;
  user_name: string;
  approval_status: "approved" | "pending_approval" | "waitlist" | "declined";
  registered_at: string;
  phone_number?: string;
  /** Their answers to the event's questions, such as a postcode. */
  registration_answers?: { label: string; answer: string }[];
  /** Where they came from, by the link they registered through. */
  utm_source?: string;
};

/** Someone who follows the calendar, as Luma's API lists a contact: since `created_at`. */
export type FlowLumaContact = {
  id: string;
  user_id: string;
  email: string;
  name: string;
  created_at: string;
};

/** An event on the calendar, as Luma's API lists one, and its guests. */
export type FlowLumaEvent = {
  id: string;
  name: string;
  url: string;
  start_at: string;
  /** Its own time zone, as Luma names it; none if not given. */
  timezone?: string;
  created_at: string;
  visibility: "public" | "private" | "members-only";
  require_approval: boolean;
  location_type: "offline" | "online";
  geo_address_json: { address?: string; city?: string; region?: string; country?: string } | null;
  /** Where it's held, on a map. */
  coordinate?: { latitude: number; longitude: number };
  /** Whom Luma shows where it is: only those going, as at someone's home. */
  location_visibility?: "guests-only";
  /** Who hosts it, as Luma's event details list them; none if not given. */
  hosts?: { id: string; email: string; name: string | null }[];
  tags: { id: string; name: string }[];
  guests: FlowLumaGuest[];
};

/** A webhook of a calendar's, as Luma's API gives one made through it, with the secret Luma made for it. */
export type FlowLumaWebhook = {
  id: string;
  url: string;
  event_types: string[];
  status: "active" | "paused";
  secret: string;
  created_at: string;
};

/** What an event's page on luma.com says of it, as far as a test changes it: its name, its start and end, and its time zone. */
export type FlowLumaPage = { name?: string; start_at?: string; end_at?: string; timezone?: string };

/**
 * A test's part of the calendar: its own events, guests of the fixture's
 * events beyond the fixture's own, by event, its own contacts, and what an
 * event's page on luma.com says of it, by event, for one renamed or moved
 * there, over what the fixture's page says; the webhooks made through the
 * API, by calendar, beyond the fixture's; with `alone`, its events and
 * contacts are the whole calendar's.
 */
export type FlowLuma = {
  events?: FlowLumaEvent[];
  guests?: Record<string, FlowLumaGuest[]>;
  contacts?: FlowLumaContact[];
  pages?: Record<string, FlowLumaPage>;
  webhooks?: Record<string, FlowLumaWebhook[]>;
  alone?: boolean;
};

/** Each Vitest test's part, by scope, for the life of the process. */
const IN_MEMORY = ((globalThis as { fixtureFlowLuma?: Map<string, FlowLuma> }).fixtureFlowLuma ??= new Map());

/** Where `scope`'s part is kept: its file in `dir`, or else this process's memory. */
const fileOf = (scope: string | undefined, dir: string | undefined) =>
  scope && dir ? `${dir}/${scope}.json` : undefined;

/**
 * Makes `luma` the test's part of the calendar, in place of any it had: a
 * flow's file in `dir` (LUMA_DIR), or with no `dir`, this process's.
 */
export function giveLuma(luma: FlowLuma, { scope = "default", dir = process.env.LUMA_DIR } = {}): void {
  const file = fileOf(scope, dir);
  if (!file) {
    IN_MEMORY.set(scope, structuredClone(luma));
    return;
  }
  const { mkdirSync, writeFileSync } = process.getBuiltinModule("node:fs");
  mkdirSync(dir!, { recursive: true });
  writeFileSync(/*turbopackIgnore: true*/ file, JSON.stringify(luma));
}

/**
 * Adds `more` to the test's part of the calendar: its events, in place of
 * any of the same ID, its guests of the fixture's events, after those
 * there, its contacts, in place of any of the same user, and what an
 * event's page says of it, in place of what the test had it say, and a
 * calendar's webhooks, in place of those the test had it have; alone if
 * either is.
 */
export function addToLuma(more: FlowLuma, { scope = "default", dir = process.env.LUMA_DIR } = {}): void {
  const luma = flowLuma(scope, dir);
  const events = more.events ?? [];
  const contacts = more.contacts ?? [];
  const guests = { ...luma.guests };
  for (const [event, added] of Object.entries(more.guests ?? {})) guests[event] = [...(guests[event] ?? []), ...added];
  giveLuma(
    {
      events: [...luma.events.filter((event) => !events.some((other) => other.id === event.id)), ...events],
      guests,
      contacts: [
        ...luma.contacts.filter((contact) => !contacts.some((other) => other.user_id === contact.user_id)),
        ...contacts,
      ],
      pages: { ...luma.pages, ...more.pages },
      webhooks: { ...luma.webhooks, ...more.webhooks },
      alone: luma.alone || !!more.alone,
    },
    { scope, dir },
  );
}

/** The test on `scope`'s part of the calendar, nothing if it gave none. */
export function flowLuma(scope = "default", dir = process.env.LUMA_DIR): Required<FlowLuma> {
  const file = fileOf(scope, dir);
  let given = structuredClone(IN_MEMORY.get(scope) ?? {});
  if (file) {
    // A path known only when it runs, in a folder of fixture builds alone (letters-inbox.ts says why it's ignored).
    const { existsSync, readFileSync } = process.getBuiltinModule("node:fs");
    given = existsSync(/*turbopackIgnore: true*/ file)
      ? (JSON.parse(readFileSync(/*turbopackIgnore: true*/ file, "utf8")) as FlowLuma)
      : {};
  }
  const { events = [], guests = {}, contacts = [], pages = {}, webhooks = {}, alone = false } = given;
  return { events, guests, contacts, pages, webhooks, alone };
}

/**
 * Keeps those the fake was asked to add to `eventId` as its guests, now,
 * with `status`, each but one the event has already, by address: on the
 * test's own event, or beside the fixture's guests of one of the fixture's.
 */
export function addGuests(
  scope: string | undefined,
  eventId: string,
  people: { email: string; name?: string }[],
  status: FlowLumaGuest["approval_status"],
  at: string,
  dir = process.env.LUMA_DIR,
): void {
  const luma = flowLuma(scope, dir);
  const own = luma.events.find((event) => event.id === eventId);
  const guests = own?.guests ?? (luma.guests[eventId] ??= []);
  for (const { email, name } of people) {
    const address = email.toLowerCase();
    if (guests.some((guest) => guest.user_email.toLowerCase() === address)) continue;
    const user = `usr-added-${address.replace(/[^a-z0-9]/g, "-")}`;
    guests.push({
      id: `gst-added-${eventId}-${user}`,
      user_id: user,
      user_email: address,
      user_name: name ?? "",
      approval_status: status,
      registered_at: at,
    });
  }
  giveLuma(luma, { scope, dir });
}

/**
 * Keeps a webhook the fake was asked to make for `calendar`, to `url`,
 * sending `types`, made now: the webhook, sending, with an ID and a secret
 * of its own, each the same in every run.
 */
export function addWebhook(
  scope: string | undefined,
  calendar: string,
  { url, types }: { url: string; types: string[] },
  at: string,
  dir = process.env.LUMA_DIR,
): FlowLumaWebhook {
  const luma = flowLuma(scope, dir);
  const webhooks = (luma.webhooks[calendar] ??= []);
  const nth = webhooks.length + 1;
  const webhook: FlowLumaWebhook = {
    id: `wh-made-${calendar}-${nth}`,
    url,
    event_types: types,
    status: "active",
    secret: `whsec-made-${calendar}-${nth}`,
    created_at: at,
  };
  webhooks.push(webhook);
  giveLuma(luma, { scope, dir });
  return webhook;
}

/** Forgets every Vitest test's part of the calendar, for a test that starts afresh. */
export function resetFlowLuma(): void {
  IN_MEMORY.clear();
}
