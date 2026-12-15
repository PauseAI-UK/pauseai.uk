import "server-only";
import { tallySources, type GuestEntry, type SourceCounts } from "@/lib/trackers";
import type { GuestStatus } from "@/lib/events/guests";
import { LUMA_PAGE_SIZE, luma, lumaGetIfFound, lumaList, lumaPost, type LumaPage } from "./luma-api.server";
import { orFallback } from "./fallback.server";
import { retryAfterOf } from "./outside-failure.server";
import { problem } from "../problems.server";
import { lumaProblems } from "@/lib/server/outside-services/luma-copy";
import type { Country } from "@/lib/organisations";
import { asksForPostalCode, postalCode } from "@/lib/postal-codes";
import { currentOrganisation } from "../organisation.server";

// An event's guests, through Luma's official API: the list, for the flyering
// trackers' tallies and for the import, which keeps each guest; how many are
// going, for the march's count; adding one, for the march's sign-up; and
// deciding one's place at an event that needs approval.

/** A guest as Luma lists them, as far as we read them: bare, or wrapped as { guest }. */
type ApiGuest = {
  id?: string;
  api_id?: string;
  user_id?: string;
  user_api_id?: string;
  user_email?: string;
  email?: string;
  user_name?: string | null;
  name?: string | null;
  approval_status?: string;
  registered_at?: string | null;
  invited_at?: string | null;
  phone_number?: string | null;
  utm_source?: string | null;
  registration_answers?: { label?: string; answer?: unknown; value?: unknown }[] | null;
};
type ApiGuestEntry = (ApiGuest & { guest?: ApiGuest }) | null;

/**
 * One page of an event's guests with Luma's status `status`, as Luma lists
 * them, cached for `revalidate` seconds if given. Throws as lumaList does.
 *
 * Luma lists everyone invited to the event too, with no registration time,
 * and there can be thousands: every contact on the calendar once an event is
 * announced to them. Nothing here wants them, so the list is read a status at
 * a time. Luma's order can't leave them out: sorted by registration, it puts
 * invitees among those who registered.
 */
async function guestsPage(
  eventId: string,
  status: GuestStatus,
  cursor?: string,
  revalidate?: number,
): Promise<LumaPage<ApiGuest>> {
  const params = new URLSearchParams({
    event_id: eventId,
    approval_status: status,
    pagination_limit: String(LUMA_PAGE_SIZE),
  });
  if (cursor) params.set("pagination_cursor", cursor);
  const page = await lumaList<ApiGuestEntry>("/v1/events/guests/list", params, revalidate);
  // Entries come as { api_id, guest } or as bare guests, depending on version.
  return { ...page, entries: page.entries.flatMap((entry) => (entry ? [entry.guest ?? entry] : [])) };
}

/** The statuses a tracker counts: every registration but a declined one. */
const COUNTED_STATUSES: GuestStatus[] = ["approved", "pending_approval", "waitlist"];

/** How long Next keeps a page of guests for the trackers before asking Luma again, in seconds. */
const TRACKER_REVALIDATE = 60;

/**
 * Pages through Luma's authenticated guest list for an event, a counted
 * status at a time (COUNTED_STATUSES), each page
 * cached for a minute, so however many open a tracker, Luma is asked about
 * once a minute. Returns null when the organisation has no Luma key or Luma errors,
 * so the page can say so rather than show a misleading zero.
 */
export async function getSourceCounts(
  eventApiId: string,
  tags: readonly string[],
  since?: Date,
  until?: Date,
): Promise<SourceCounts | null> {
  return orFallback(lumaProblems.lumaGuestsDown(), null, async () => {
    const entries: GuestEntry[] = [];
    for (const status of COUNTED_STATUSES) {
      let cursor: string | undefined;
      do {
        const page = await guestsPage(eventApiId, status, cursor, TRACKER_REVALIDATE);
        for (const guest of page.entries) entries.push({ guest });
        cursor = page.nextCursor;
      } while (cursor);
    }
    return tallySources(entries, tags, since, until);
  });
}

/**
 * A flyering race's two windows over the same guest list (Next dedupes the
 * identical Luma fetches): the race itself, and everything after it.
 */
export function getRaceCounts(
  eventApiId: string,
  tags: readonly string[],
  open: Date,
  close: Date,
): Promise<[SourceCounts | null, SourceCounts | null]> {
  return Promise.all([getSourceCounts(eventApiId, tags, open, close), getSourceCounts(eventApiId, tags, close)]);
}

/** How long Next keeps an event's guest count before asking Luma again, in seconds. */
const GUEST_COUNT_REVALIDATE = 60;

/**
 * How many guests are going to an event: those Luma has approved, as its
 * event page counts them, from the event's details
 * (https://docs.luma.com/reference/get_v1-events-get), which give the counts
 * only for an event our calendar manages. Cached for a minute, so however
 * many visitors ask, Luma is asked about once a minute. Null when Luma
 * gives no count, so the page can show nothing rather than a misleading
 * zero, and null, reported, when the organisation in hand's key isn't set
 * or Luma errs.
 */
export async function getEventGuestCount(eventId: string): Promise<number | null> {
  return orFallback(lumaProblems.lumaGuestsDown(), null, async () => {
    const res = await luma.api(`/v1/events/get?${new URLSearchParams({ event_id: eventId })}`, {
      next: { revalidate: GUEST_COUNT_REVALIDATE },
    });
    const data = (await luma.json(res)) as { guest_counts?: { approved?: { guests?: unknown } } } | null;
    const going = data?.guest_counts?.approved?.guests;
    return typeof going === "number" ? going : null;
  });
}

/** A guest as the import keeps them. */
export type EventGuest = {
  id: string;
  userId: string;
  email: string;
  name: string;
  /** approved, pending_approval, waitlist, declined, or invited (never registered). */
  approvalStatus: string;
  /** When they registered, none for one a host added to the event or invited. */
  registeredAt: string | null;
  /** When a host added them to the event, or invited them, if they did. */
  invitedAt: string | null;
  phone: string | null;
  /** Their answer to the registration question kept as their postal code (questionKept), as their organisation's country keeps one, or null for one that isn't. */
  postcode: string | null;
  /** Their answer to the one kept as the first line of their address, as typed. */
  addressFirstLine: string | null;
  utmSource: string | null;
};

/** What the site keeps of a guest's answers to an event's questions, and sends for someone it registers. */
export type AnswerKept = "postcode" | "addressFirstLine";

/** A question asking for an address's first line, by its label. */
const ADDRESS_LABEL = /first line of your address/i;

/**
 * What the site keeps of the answers to a registration question, by its
 * label: a postal code for one asking for one of `country`'s, in its words
 * (asksForPostalCode()), the first line of an address for one containing
 * "First line of your address", in any case; null for any other question,
 * whose answers it doesn't keep.
 */
export function questionKept(label: string, country: Country): AnswerKept | null {
  if (asksForPostalCode(label, country)) return "postcode";
  return ADDRESS_LABEL.test(label) ? "addressFirstLine" : null;
}

/** The guest's answer to the first question kept as `kept`, if the event asked one and they gave it, as typed. */
function answerKept(guest: ApiGuest, kept: AnswerKept, country: Country): string | null {
  for (const answer of guest.registration_answers ?? []) {
    if (questionKept(answer.label ?? "", country) !== kept) continue;
    const given = typeof answer.answer === "string" ? answer.answer : answer.value;
    if (typeof given === "string" && given.trim()) return given.trim();
  }
  return null;
}

/** A guest as the import keeps them, in `country`, or none for one without an ID, user or email. */
function eventGuest(guest: ApiGuest, country: Country): EventGuest[] {
  const id = guest.id ?? guest.api_id;
  const userId = guest.user_id ?? guest.user_api_id;
  const email = guest.user_email ?? guest.email;
  if (!id || !userId || !email) return [];
  return [
    {
      id,
      userId,
      email,
      name: guest.user_name ?? guest.name ?? "",
      approvalStatus: guest.approval_status ?? "",
      registeredAt: guest.registered_at ?? null,
      invitedAt: guest.invited_at ?? null,
      phone: guest.phone_number || null,
      postcode: keptCode(answerKept(guest, "postcode", country), country),
      addressFirstLine: answerKept(guest, "addressFirstLine", country),
      utmSource: guest.utm_source || null,
    },
  ];
}

/** A postal code answered, as `country` keeps one, or null. */
function keptCode(answer: string | null, country: Country): string | null {
  return answer && postalCode(answer, country);
}

/** The organisation's country, whose postal code question an event asks. */
async function countryNow(): Promise<Country> {
  return (await currentOrganisation()).country;
}

/** One page of an event's guests with status `status`, for the import. Throws as lumaList does. */
export async function listEventGuests(
  eventId: string,
  status: GuestStatus,
  cursor?: string,
): Promise<LumaPage<EventGuest>> {
  const page = await guestsPage(eventId, status, cursor);
  const country = await countryNow();
  return { ...page, entries: page.entries.flatMap((guest) => eventGuest(guest, country)) };
}

/**
 * One guest of an event, by their guest ID
 * (https://docs.luma.com/reference/get_v1-events-guests-get.md), as a page
 * of one, for the import; a page of none when Luma has no such guest; with
 * the requests left in this minute either way. Throws as lumaGetIfFound does.
 */
export async function getEventGuest(eventId: string, guestId: string): Promise<LumaPage<EventGuest>> {
  const { data, remaining } = await lumaGetIfFound<ApiGuest>(
    "/v1/events/guests/get",
    new URLSearchParams({ event_id: eventId, id: guestId }),
  );
  return { entries: data ? eventGuest(data, await countryNow()) : [], remaining };
}

/** How long adding a guest may take, Luma's answers and any waits included, before the sign-up gives up and says so. */
const ADD_GUEST_TIMEOUT_MS = 5000;

/**
 * Someone to register: their name and email, and their answers to the
 * questions an event may ask, which go to the event that asks them.
 */
export type NewGuest = {
  name: string;
  email: string;
  /** For a question kept as a postal code (questionKept). */
  postcode?: string | null;
  /** For a question kept as the first line of an address. */
  addressFirstLine?: string | null;
};

/**
 * What adding a guest came to. "added" means Luma took the request: it adds
 * guests in the background, so it doesn't prove the guest is there yet.
 * "skipped" is Luma declining this guest (unsubscribed from the calendar,
 * removed or blocked). "not-configured" is the organisation having no Luma key.
 */
export type LumaAddGuestResult =
  { status: "added" } | { status: "skipped" } | { status: "not-configured" } | { status: "failed" };

/**
 * Registers one guest for an event, through Luma's add-guests call
 * (https://docs.luma.com/reference/post_v1-events-guests-add), as
 * addGuests does. Luma then emails them its confirmation, or, for an event
 * that needs approval, that their request is waiting. Never throws: every
 * outcome, a missing key, an error, a timeout, comes back as a result, for
 * the caller to tell the visitor.
 */
export async function addLumaGuest(
  eventId: string,
  guest: NewGuest,
  timeoutMs = ADD_GUEST_TIMEOUT_MS,
): Promise<LumaAddGuestResult> {
  try {
    const key = await luma.keyIfAny();
    if (!key) return { status: "not-configured" };
    const skipped = await addGuests(eventId, [guest], key, timeoutMs);
    return skipped.has(guest.email.toLowerCase()) ? { status: "skipped" } : { status: "added" };
  } catch (error) {
    // Whatever went wrong, the visitor is told it failed: a bug of ours here is reported like Luma failing.
    problem(lumaProblems.lumaRefusedGuest(), error);
    return { status: "failed" };
  }
}

/** How many guests go in one call to Luma, and how long the call may take. */
export const GUESTS_AT_ONCE = 100;
const ADD_GUESTS_TIMEOUT_MS = 15000;

/**
 * Registers guests for an event, a batch at a time, with what became of each
 * by their email, lower case. A batch that fails fails for all in it, the
 * others going ahead. Never throws, as addLumaGuest.
 */
export async function addLumaGuests(
  eventId: string,
  guests: NewGuest[],
): Promise<Map<string, LumaAddGuestResult["status"]>> {
  const key = await orFallback(lumaProblems.lumaRefusedGuest(), "failed" as const, () => luma.keyIfAny());
  const statuses = new Map<string, LumaAddGuestResult["status"]>();
  for (let i = 0; i < guests.length; i += GUESTS_AT_ONCE) {
    const batch = guests.slice(i, i + GUESTS_AT_ONCE);
    const skipped =
      key === "failed"
        ? key
        : key === null
          ? "not-configured"
          : await orFallback(lumaProblems.lumaRefusedGuest(), "failed" as const, () =>
              addGuests(eventId, batch, key, ADD_GUESTS_TIMEOUT_MS),
            );
    for (const { email } of batch) {
      const lower = email.toLowerCase();
      statuses.set(lower, typeof skipped === "string" ? skipped : skipped.has(lower) ? "skipped" : "added");
    }
  }
  return statuses;
}

const ADD_GUESTS_URL = "https://public-api.luma.com/v1/events/guests/add";

/**
 * One call to add guests, after asking Luma about the event: each with
 * their answers to the questions it asks, and, if it needs approval, as
 * waiting for it, as if they'd registered on its page. Luma adds a guest the
 * site sends without a status as going, even to an event that needs
 * approval. Returns the emails Luma skipped, lower case. Throws when Luma
 * refuses either call or `timeoutMs` passes.
 */
async function addGuests(eventId: string, guests: NewGuest[], key: string, timeoutMs: number): Promise<Set<string>> {
  const deadline = Date.now() + timeoutMs;
  const event = await eventForGuests(eventId, key, deadline);
  const country = await countryNow();
  const res = await lumaRetrying(ADD_GUESTS_URL, deadline, (signal) =>
    luma.ask(ADD_GUESTS_URL, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", "x-luma-api-key": key },
      body: JSON.stringify({
        event_id: eventId,
        guests: guests.map((guest) => {
          const answers = answersFor(event.questions, guest, country);
          // Luma takes a guest with no name, which an upload's row can be.
          return {
            email: guest.email,
            ...(guest.name && { name: guest.name }),
            ...(answers.length > 0 && { registration_answers: answers }),
          };
        }),
        ...(event.requireApproval && { approval_status: "pending_approval" }),
      }),
      signal,
      answers: [429],
    }),
  );
  const data = (await luma.json(res)) as { skipped?: { email?: unknown }[] } | null;
  return new Set((data?.skipped ?? []).flatMap((s) => (typeof s.email === "string" ? [s.email.toLowerCase()] : [])));
}

/** What adding guests needs to know of an event: whether it needs approval, and the questions it asks. */
type EventForGuests = { requireApproval: boolean; questions: { id: string; label: string }[] };

/** How long Next keeps an event's details for adding guests, in seconds, so a busy form asks Luma about once a minute. */
const EVENT_REVALIDATE = 60;

/** The event's details for adding guests, from Get Event (https://docs.luma.com/reference/get_v1-events-get). Throws as addGuests does. */
async function eventForGuests(eventId: string, key: string, deadline: number): Promise<EventForGuests> {
  const url = `https://public-api.luma.com/v1/events/get?${new URLSearchParams({ event_id: eventId })}`;
  const res = await lumaRetrying(url, deadline, (signal) =>
    luma.ask(url, {
      headers: { "x-luma-api-key": key, accept: "application/json" },
      next: { revalidate: EVENT_REVALIDATE },
      signal,
      answers: [429],
    }),
  );
  const data = (await luma.json(res)) as {
    require_approval?: unknown;
    registration_questions?: { id?: unknown; label?: unknown }[] | null;
  } | null;
  return {
    requireApproval: data?.require_approval === true,
    questions: (data?.registration_questions ?? []).flatMap(({ id, label }) =>
      typeof id === "string" && typeof label === "string" ? [{ id, label }] : [],
    ),
  };
}

/**
 * A guest's answers to an event's questions: their postal code, and the first
 * line of their address, to each question that asks in `country`'s words, where they gave one.
 * Nothing for a question the event doesn't ask, which Luma would refuse.
 */
function answersFor(questions: EventForGuests["questions"], guest: NewGuest, country: Country) {
  return questions.flatMap(({ id, label }) => {
    const kept = questionKept(label, country);
    const value = kept && guest[kept];
    return value?.trim() ? [{ question_id: id, value: value.trim() }] : [];
  });
}

/** How many times a request Luma refused for its rate limit is sent again. */
const RATE_LIMIT_RETRIES = 3;

/**
 * Sends a request to `url` until Luma doesn't refuse it for its rate limit:
 * again after the wait its Retry-After asks, a few times, if that wait ends
 * before `deadline`; else Luma's refusal is thrown. `send` takes a 429 as an
 * answer, and throws for any other refusal. Each try is given what time is
 * left.
 */
async function lumaRetrying(
  url: string,
  deadline: number,
  send: (signal: AbortSignal) => Promise<Response>,
): Promise<Response> {
  for (let tries = 0; ; tries++) {
    const res = await send(AbortSignal.timeout(Math.max(0, deadline - Date.now())));
    if (res.status !== 429) return res;
    const wait = retryAfterOf(res);
    if (wait === undefined || tries === RATE_LIMIT_RETRIES || Date.now() + wait * 1000 >= deadline) {
      throw await luma.refusal(res, url, {});
    }
    await new Promise((resolve) => setTimeout(resolve, wait * 1000));
  }
}

/**
 * Approves or declines guest `guestId`'s place at event `eventId`, through
 * Luma's Update Guest Status call
 * (https://public-api.luma.com/openapi.json, /v1/events/guests/update-status).
 * Luma emails the guest its decision. Throws an OutsideFailure when Luma
 * refuses it or the key isn't set.
 */
export async function decideLumaGuest(
  eventId: string,
  guestId: string,
  status: "approved" | "declined",
): Promise<void> {
  await lumaPost("/v1/events/guests/update-status", { event_id: eventId, guest_id: guestId, status });
}
