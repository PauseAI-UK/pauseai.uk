import "server-only";
import type { Organisation } from "@/lib/organisations";
import type { LumaEvent } from "@/lib/site-events";
import { now } from "@/lib/now";
import {
  LUMA_NOT_A_CONTACT,
  LUMA_PAGE_SIZE,
  lumaGet,
  lumaKeyForPage,
  lumaList,
  lumaPost,
  type LumaPage,
} from "./luma-api.server";
import { orFallback } from "./fallback.server";
import { OutsideFailure, outsideJson, refusal } from "./outside-failure.server";
import { lumaFake } from "@/lib/server/fixtures/fakes/luma";
import { outsideFetch, type Outside } from "./outside-fetch.server";
import { lumaProblems } from "@/lib/server/outside-services/luma-copy";

const LUMA: Outside = { service: "luma", fake: lumaFake };

/** The two halves of the calendar: from today on, and before today. */
export type EventPeriod = "future" | "past";

/**
 * Where an event is, as Luma's API gives it (`geo_address_json`): the
 * venue's name (`address`), its `full_address`, city, region and country,
 * and more the site keeps without reading, such as the maps' place IDs.
 */
export type LumaLocation = {
  address?: string | null;
  full_address?: string | null;
  city?: string | null;
  region?: string | null;
  country?: string | null;
  [more: string]: unknown;
};

/** Who Luma shows an event's location to: everyone, or only those registered. */
export type LocationVisibility = "public" | "guests-only";

/** An event as Luma's official API lists it. Only the fields the site reads. */
type ApiEvent = {
  id?: string;
  api_id?: string;
  access?: string;
  url?: string;
  name?: string;
  start_at?: string;
  /** When it was made on Luma. */
  created_at?: string;
  timezone?: string;
  cover_url?: string;
  location_type?: string;
  /** "public", "members-only" or "private". */
  visibility?: string;
  /** Whether the hosts approve each guest. */
  require_approval?: boolean;
  geo_address_json?: LumaLocation | null;
  coordinate?: { latitude?: number; longitude?: number } | null;
  /** "guests-only" when only those registered should see where it is. */
  location_visibility?: string;
  /** The calendar's tags on it: a local group, Big events, Online. */
  tags?: ({ name?: string } | null)[] | null;
};

/** `date` moved back to midnight UTC. */
function startOfDay(date: Date): Date {
  date.setUTCHours(0, 0, 0, 0);
  return date;
}

/**
 * `organisation`'s Luma calendar's events, through Luma's official API
 * (its key, scoped to the calendar), for a public page. "future" is
 * soonest first and "past" most recent first, so both arrive
 * nearest-to-today first. Null when they can't be had: the organisation
 * has no key, or Luma fails. The organisation is named rather than read
 * from the request, so a page that shows them can be built ahead of time.
 *
 * The split is at midnight UTC, so an event stays listed as upcoming for the
 * rest of its day. It also keeps the URL, and so Next's cached fetch, the same
 * all day.
 */
export async function getEvents(
  organisation: Organisation,
  period: EventPeriod = "future",
): Promise<LumaEvent[] | null> {
  // Loaded when it's first asked, as the key store is (lumaKeyIfAny()): the gallery's browser tests bundle this.
  const { inOrganisation } = await import("@/lib/server/organisation.server");
  return inOrganisation(organisation, async () => {
    const key = await lumaKeyForPage();
    if (!key) return null;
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
    return publicEvents(key, params);
  });
}

/** `organisation`'s events, as getEvents gives them, or none when they can't be had, for a page that leaves them out then. */
export async function eventsOrNone(organisation: Organisation, period: EventPeriod = "future"): Promise<LumaEvent[]> {
  return (await getEvents(organisation, period)) ?? [];
}

/** The calendar's public events that `params` asks for, by `key`; null, reported, if Luma fails. */
async function publicEvents(key: string, params: URLSearchParams): Promise<LumaEvent[] | null> {
  return orFallback(lumaProblems.lumaEventsDown(), null, async () => {
    const res = await outsideFetch(LUMA, `https://public-api.luma.com/v1/calendars/events/list?${params}`, {
      headers: { "x-luma-api-key": key, accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!res.ok) throw refusal("luma", res);
    const data = await outsideJson("luma", res);
    const events: (ApiEvent | null)[] = data?.entries ?? [];
    return events.flatMap((event) => {
      // The API key can see members-only and private events too; the site
      // lists only public ones. Rendering also assumes a url and start time
      // (EventList key, links, date formatting).
      if (event?.visibility !== "public" || !event.url || !event.start_at) return [];
      return [toLumaEvent(event, event.url, event.start_at)];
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
function toLumaEvent(event: ApiEvent, url: string, start_at: string): LumaEvent {
  const geo = event.geo_address_json;
  const guestsOnly = event.location_visibility === "guests-only";
  const coordinate = guestsOnly ? undefined : event.coordinate;
  return {
    url: /^https?:\/\//.test(url) ? new URL(url).pathname.replace(/^\//, "") : url,
    name: event.name ?? "",
    start_at,
    timezone: event.timezone,
    cover_url: event.cover_url,
    location_type: event.location_type,
    geo_address_info: geo
      ? {
          address: guestsOnly ? undefined : (geo.address ?? undefined),
          city: geo.city ?? undefined,
          region: geo.region ?? undefined,
          country: geo.country ?? undefined,
        }
      : undefined,
    place:
      typeof coordinate?.latitude === "number" && typeof coordinate.longitude === "number"
        ? { latitude: coordinate.latitude, longitude: coordinate.longitude }
        : undefined,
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
  /** When it was made on Luma, if Luma says. */
  createdAt: string | null;
  visibility: EventVisibility;
  requireApproval: boolean;
  /** Luma's location, whole: none for one online or with no location set. */
  location: LumaLocation | null;
  locationVisibility: LocationVisibility;
};

/** Luma's visibility as the import keeps it: one it doesn't know is taken as private, so it's never shown as public. */
function visibilityOf(visibility: string | undefined): EventVisibility {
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
  const page = await lumaList<ApiEvent | null>("/v1/calendars/events/list", params);
  return {
    ...page,
    entries: page.entries.flatMap((event) => {
      const id = event?.id ?? event?.api_id;
      if (!event || !id || !event.url || !event.start_at) return [];
      return [
        {
          ...toLumaEvent(event, event.url, event.start_at),
          id,
          access: event.access === "view" ? "view" : "manage",
          tags: (event.tags ?? []).flatMap((tag) => (tag?.name ? [tag.name] : [])),
          createdAt: event.created_at ?? null,
          visibility: visibilityOf(event.visibility),
          requireApproval: event.require_approval === true,
          location: event.geo_address_json ?? null,
          locationVisibility: event.location_visibility === "guests-only" ? "guests-only" : "public",
        },
      ];
    }),
  };
}

/** The names of the calendar's event tags (https://docs.luma.com/reference/get_v1-calendars-event-tags-list). Throws as lumaList does. */
export async function listEventTags(): Promise<string[]> {
  const page = await lumaList<{ name?: string } | null>("/v1/calendars/event-tags/list", new URLSearchParams());
  return page.entries.flatMap((tag) => (tag?.name ? [tag.name] : []));
}

/**
 * Gives an event on our calendar one of the calendar's tags, by name
 * (https://docs.luma.com/reference/post_v1-calendars-event-tags-apply), which
 * does nothing to one that has it. Throws as lumaPost does, or if Luma says the
 * event isn't on the calendar.
 */
export async function applyEventTag(tag: string, eventId: string): Promise<void> {
  const { skipped_count } = await lumaPost<{ skipped_count?: number }>("/v1/calendars/event-tags/apply", {
    tag,
    event_ids: [eventId],
  });
  if (skipped_count) {
    throw new OutsideFailure("luma", "not-found", {
      message: `Luma skipped event ${eventId}: it isn't on the calendar`,
    });
  }
}

/** A contact of the calendar, and since when. */
export type CalendarContact = { userId: string; email: string; name: string; createdAt: string };

type ApiContact = { id?: string; user_id?: string; email?: string; name?: string | null; created_at?: string } | null;

/** One page of the calendar's contacts, newest first, for the import. Throws as lumaList does. */
export async function listCalendarContacts(cursor?: string): Promise<LumaPage<CalendarContact>> {
  const params = new URLSearchParams({
    sort_column: "created_at",
    sort_direction: "desc",
    pagination_limit: String(LUMA_PAGE_SIZE),
  });
  if (cursor) params.set("pagination_cursor", cursor);
  const page = await lumaList<ApiContact>("/v1/calendars/contacts/list", params);
  return {
    ...page,
    entries: page.entries.flatMap((contact) => {
      const userId = contact?.user_id ?? contact?.id;
      if (!userId || !contact?.email || !contact.created_at) return [];
      return [{ userId, email: contact.email, name: contact.name ?? "", createdAt: contact.created_at }];
    }),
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
    await lumaPost("/v1/calendars/contacts/remove", { email });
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
  const { data } = await lumaGet<{ calendar?: { name?: string; url?: string } }>(
    "/v1/calendar/get",
    new URLSearchParams(),
  );
  return { name: data.calendar?.name ?? "", url: data.calendar?.url ?? "" };
}
