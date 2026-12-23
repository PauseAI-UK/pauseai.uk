import "server-only";
import { z } from "zod";
import type { Organisation } from "@/lib/organisations";
import type { LumaEvent } from "@/lib/site-events";
import { now } from "@/lib/now";
import { LUMA_NOT_A_CONTACT, LUMA_PAGE_SIZE, lumaGet, lumaList, lumaPost, type LumaPage } from "./luma-api.server";
import { orFallback } from "./fallback.server";
import { OutsideFailure } from "./outside-failure.server";
import { lumaProblems } from "@/lib/server/outside-services/luma-copy";

/** The two halves of the calendar: from today on, and before today. */
export type EventPeriod = "future" | "past";

/**
 * Where an event is, as Luma's API gives it (`geo_address_json`): the
 * venue's name (`address`), its `full_address`, city, region and country,
 * and more the site keeps without reading, such as the maps' place IDs.
 */
const LOCATION = z.looseObject({
  address: z.string().nullable(),
  full_address: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
  country: z.string().nullable(),
});
export type LumaLocation = z.infer<typeof LOCATION>;

/** Who Luma shows an event's location to: everyone, or only those registered. */
export type LocationVisibility = "public" | "guests-only";

/** What the site reads of any event on the calendar, whoever runs it (https://public-api.luma.com/openapi.json, CalendarEvent). */
const ANY_EVENT = {
  id: z.string(),
  url: z.string(),
  name: z.string(),
  start_at: z.string(),
  /** When it was made on Luma. */
  created_at: z.string(),
  timezone: z.string(),
  geo_address_json: LOCATION.nullable(),
  coordinate: z.object({ latitude: z.number(), longitude: z.number() }).nullable(),
  /** The calendar's tags on it: a local group, Big events, Online. */
  tags: z.array(z.object({ name: z.string() })),
};

/** An event as Luma's official API lists it: only the fields the site reads. */
const EVENT = z.discriminatedUnion("platform", [
  z.object({
    ...ANY_EVENT,
    platform: z.literal("luma"),
    /** "manage" for our own events, "view" for one another calendar runs. */
    access: z.string(),
    cover_url: z.string(),
    location_type: z.string(),
    /** "public", "members-only" or "private". */
    visibility: z.string(),
    /** Whether the hosts approve each guest. */
    require_approval: z.boolean(),
    /** "guests-only" when only those registered should see where it is. */
    location_visibility: z.string(),
  }),
  // An event on another site, which the calendar only links to: Luma knows nothing more of it.
  z.object({ ...ANY_EVENT, platform: z.literal("external") }),
]);
type ApiEvent = z.infer<typeof EVENT>;

/** `date` moved back to midnight UTC. */
function startOfDay(date: Date): Date {
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

/**
 * `organisation`'s Luma calendar's events, through Luma's official API
 * (its key, scoped to the calendar), for a public page. "future" is
 * soonest first and "past" most recent first, so both arrive
 * nearest-to-today first. Null, reported, when they can't be had: the
 * organisation's key isn't set or can't be read, or Luma fails. The
 * organisation is named rather than read from the request, so a page that
 * shows them can be built ahead of time.
 *
 * The split is at midnight UTC, so an event stays listed as upcoming for the
 * rest of its day. It also keeps the URL, and so Next's cached fetch, the same
 * all day.
 */
export async function getEvents(
  organisation: Organisation,
  period: EventPeriod = "future",
): Promise<LumaEvent[] | null> {
  // Loaded when it's first asked, as the key store is (OutsideBinding's keyIfAny()): the gallery's browser tests
  // bundle this.
  const { inOrganisation } = await import("@/lib/server/organisation.server");
  return inOrganisation(organisation, async () => {
    const today = startOfDay(now());
    const params = new URLSearchParams({
      [period === "future" ? "after" : "before"]: today.toISOString(),
      sort_column: "start_at",
      sort_direction: period === "future" ? "asc" : "desc",
      pagination_limit: "50",
    });
    // Events listed on the calendar but run from another (e.g. a local group's
    // own Luma calendar) only come back if asked for, as "view".
    params.append("access", "manage");
    params.append("access", "view");
    return publicEvents(params);
  });
}

/** `organisation`'s events, as getEvents gives them, or none when they can't be had, for a page that leaves them out then. */
export async function eventsOrNone(organisation: Organisation, period: EventPeriod = "future"): Promise<LumaEvent[]> {
  return (await getEvents(organisation, period)) ?? [];
}

/** The calendar's public events that `params` asks for; null, reported, if Luma fails. */
async function publicEvents(params: URLSearchParams): Promise<LumaEvent[] | null> {
  return orFallback(lumaProblems.lumaEventsDown(), null, async () => {
    const { entries } = await lumaList("/v1/calendars/events/list", EVENT, params, 3600);
    return entries.flatMap((event) => {
      // The API key can see members-only and private events too; the site
      // lists only public ones, and says nothing of who may see an event
      // on another site, so those are left out.
      return event.platform === "luma" && event.visibility === "public" ? [toLumaEvent(event)] : [];
    });
  });
}

/**
 * The shape the rest of the site uses: the event's slug as its url, no
 * location for an online event, and where an in-person one is when Luma knows.
 *
 * The API key sees the venue even when it's for guests only; then the site
 * gives just the town, so the event still shows as in person, and no place.
 */
function toLumaEvent(event: ApiEvent): LumaEvent {
  const { url, geo_address_json: geo } = event;
  const guestsOnly = event.platform === "luma" && event.location_visibility === "guests-only";
  const coordinate = guestsOnly ? undefined : event.coordinate;
  return {
    url: /^https?:\/\//.test(url) ? new URL(url).pathname.replace(/^\//, "") : url,
    name: event.name,
    start_at: event.start_at,
    timezone: event.timezone,
    ...(event.platform === "luma" && { cover_url: event.cover_url, location_type: event.location_type }),
    geo_address_info: geo
      ? {
          address: guestsOnly ? undefined : (geo.address ?? undefined),
          city: geo.city ?? undefined,
          region: geo.region ?? undefined,
          country: geo.country ?? undefined,
        }
      : undefined,
    place: coordinate ?? undefined,
  };
}

/** Who can see an event on Luma: anyone, the calendar's members, or only those invited or given its link. */
export type EventVisibility = "public" | "members-only" | "private";

/**
 * An event as the import keeps it: the site's shape, plus Luma's ID, whether
 * we manage it, its tags' names, who can see it and whether guests need
 * approving, and where it is as Luma gives it, whoever Luma shows that to.
 */
export type CalendarEvent = LumaEvent & {
  id: string;
  /** 'manage' for our own events; 'view' for one another calendar runs, whose guests Luma doesn't show us. */
  access: "manage" | "view";
  tags: string[];
  /** When it was made on Luma. */
  createdAt: string;
  visibility: EventVisibility;
  requireApproval: boolean;
  /** Luma's location, whole: none for one online or with no location set. */
  location: LumaLocation | null;
  locationVisibility: LocationVisibility;
};

/** Luma's visibility as the import keeps it: one it doesn't know is taken as private, so it's never shown as public. */
function visibilityOf(visibility: string): EventVisibility {
  return visibility === "public" || visibility === "members-only" ? visibility : "private";
}

/**
 * One page of every event on our calendar, public or not, newest first,
 * managed by us or listed from another calendar, for the import. Throws as
 * lumaList does. With neither `before` nor `after`, Luma lists the past and
 * the future, private events too, though its docs don't say so.
 */
export async function listCalendarEvents(cursor?: string): Promise<LumaPage<CalendarEvent>> {
  const params = new URLSearchParams({
    sort_column: "start_at",
    sort_direction: "desc",
    pagination_limit: String(LUMA_PAGE_SIZE),
  });
  params.append("access", "manage");
  params.append("access", "view");
  if (cursor) params.set("pagination_cursor", cursor);
  const page = await lumaList("/v1/calendars/events/list", EVENT, params);
  return {
    ...page,
    entries: page.entries.map((event) => {
      // One on another site is taken as private, as Luma doesn't say who may see it, with no guests to approve.
      const { access, visibility, require_approval, location_visibility } =
        event.platform === "luma"
          ? event
          : { access: "manage", visibility: "private", require_approval: false, location_visibility: "public" };
      return {
        ...toLumaEvent(event),
        id: event.id,
        access: access === "view" ? "view" : "manage",
        tags: event.tags.map((tag) => tag.name),
        createdAt: event.created_at,
        visibility: visibilityOf(visibility),
        requireApproval: require_approval,
        location: event.geo_address_json,
        locationVisibility: location_visibility === "guests-only" ? "guests-only" : "public",
      };
    }),
  };
}

/** A tag of the calendar's, as far as we read it. */
const TAG = z.object({ name: z.string() });

/** The names of the calendar's event tags (https://docs.luma.com/reference/get_v1-calendars-event-tags-list). Throws as lumaList does. */
export async function listEventTags(): Promise<string[]> {
  const page = await lumaList("/v1/calendars/event-tags/list", TAG, new URLSearchParams());
  return page.entries.map((tag) => tag.name);
}

/**
 * Gives an event on our calendar one of the calendar's tags, by name
 * (https://docs.luma.com/reference/post_v1-calendars-event-tags-apply), which
 * does nothing to one that has it. Throws as lumaPost does, or if Luma says the
 * event isn't on the calendar.
 */
export async function applyEventTag(tag: string, eventId: string): Promise<void> {
  const { skipped_count } = await lumaPost(
    "/v1/calendars/event-tags/apply",
    z.object({ skipped_count: z.number() }),
    { tag, event_ids: [eventId] },
    // A tag applied again does nothing.
    "same-result",
  );
  if (skipped_count) {
    throw new OutsideFailure("luma", "not-found", {
      message: `Luma skipped event ${eventId}: it isn't on the calendar`,
    });
  }
}

/** A contact of the calendar, and since when. */
export type CalendarContact = { userId: string; email: string; name: string; createdAt: string };

const CONTACT = z.object({
  user_id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  created_at: z.string(),
});

/** One page of the calendar's contacts, newest first, for the import. Throws as lumaList does. */
export async function listCalendarContacts(cursor?: string): Promise<LumaPage<CalendarContact>> {
  const params = new URLSearchParams({
    sort_column: "created_at",
    sort_direction: "desc",
    pagination_limit: String(LUMA_PAGE_SIZE),
  });
  if (cursor) params.set("pagination_cursor", cursor);
  const page = await lumaList("/v1/calendars/contacts/list", CONTACT, params);
  return {
    ...page,
    entries: page.entries.map((contact) => ({
      userId: contact.user_id,
      email: contact.email,
      name: contact.name ?? "",
      createdAt: contact.created_at,
    })),
  };
}

/**
 * Takes an address off the calendar's contacts, so Luma sends it none of the
 * calendar's invites or newsletters
 * (https://docs.luma.com/reference/post_v1-calendars-contacts-remove). They
 * can still register for events, and follow again themselves. An address
 * that isn't a contact is off the calendar already, so Luma's 404 for it is
 * done; Luma's docs don't list that answer, but its message says so
 * (LUMA_NOT_A_CONTACT). Otherwise throws as lumaPost does.
 */
export async function removeCalendarContact(email: string): Promise<void> {
  try {
    await lumaPost("/v1/calendars/contacts/remove", z.object({}), { email }, "same-result");
  } catch (error) {
    if (!(error instanceof OutsideFailure && error.serviceCode === LUMA_NOT_A_CONTACT)) throw error;
  }
}

/**
 * The calendar the organisation's key is for, by its name and its page on
 * luma.com (https://docs.luma.com/reference/get_v1-calendar-get), which the
 * Keys page asks to show the key works. Throws as lumaGet does.
 */
export async function lumaCalendar(): Promise<{ name: string; url: string }> {
  const { data } = await lumaGet(
    "/v1/calendar/get",
    z.object({ calendar: z.object({ name: z.string(), url: z.string() }) }),
    new URLSearchParams(),
  );
  return { name: data.calendar.name, url: data.calendar.url };
}
