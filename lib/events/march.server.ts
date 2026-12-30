import "server-only";
import type { FeaturedGuest } from "@/lib/going";
import type { FreezeMarches } from "@/lib/content/freeze-signups";
import { marchAt, MARCHES, marchNamed, marchNameOf, marchSaid, type March, type MarchId } from "@/lib/marches";
import { inOrganisation } from "@/lib/server/organisation.server";
import { getEventGuestCount } from "@/lib/server/outside-services/luma-guests.server";
import { getEventGoing, getPublicEvent } from "@/lib/server/outside-services/luma-public.server";
import { MARCH_CITIES, MARCH_PLACES, type MarchPlaceId } from "./march-places";

// What a march is called and when it is, how many are going to it, or to the March to Freeze AI
// in every city, and who Luma features of them, for its page. A march's Luma event is counted with its organisation's key, named
// rather than read from the request, so a page that shows a count can be
// built ahead of time, and on every deploy, as reading a count joins no
// one, so a preview shows the real number. Its event's public page needs no
// key, but is asked for as the organisation's too, so that Luma failing is a
// problem its staff see.

/** How many are going to march `id`, as getEventGuestCount counts them: null when Luma can't say. */
export function marchSignupCount(id: MarchId): Promise<number | null> {
  const { organisation, lumaEventId } = MARCHES[id];
  return inOrganisation(organisation, () => getEventGuestCount(lumaEventId));
}

/**
 * How many are going to each place's march (MARCH_PLACES), as
 * marchSignupCount() counts them. Null for a place with no march, and for
 * one Luma can't say of.
 */
export async function freezeSignupCounts(): Promise<Record<MarchPlaceId, number | null>> {
  const counts = await Promise.all(
    MARCH_PLACES.map(async ({ id, march }) => [id, march === null ? null : await marchSignupCount(march)] as const),
  );
  return Object.fromEntries(counts) as Record<MarchPlaceId, number | null>;
}

/**
 * How many are going to the March to Freeze AI, in every city: each
 * march's count (freezeSignupCounts()) added together. A march Luma can't
 * say of is left out, so one organisation's key or Luma's slowness doesn't
 * hide the rest; null when it can say of none.
 */
export async function freezeSignupCount(): Promise<number | null> {
  const known = Object.values(await freezeSignupCounts()).filter((count) => count !== null);
  return known.length === 0 ? null : known.reduce((total, count) => total + count, 0);
}

/** The guests Luma features for march `id`, as its page on luma.com shows them: none when Luma can't say. */
export async function marchGuests(id: MarchId): Promise<FeaturedGuest[]> {
  const { organisation, lumaEventId } = MARCHES[id];
  return (await inOrganisation(organisation, () => getEventGoing(lumaEventId)))?.guests ?? [];
}

/**
 * The guests Luma features for the March to Freeze AI, in every city: each
 * march's (marchGuests()) in turn, one from each before a second from any,
 * so the few faces a page shows are of them all. Someone featured for more
 * than one is there once.
 */
export async function freezeGuests(): Promise<FeaturedGuest[]> {
  const each = await Promise.all(MARCH_CITIES.map(({ march }) => marchGuests(march)));
  const most = Math.max(...each.map((guests) => guests.length));
  const inTurn = Array.from({ length: most }, (_, nth) => each.flatMap((guests) => guests.slice(nth, nth + 1))).flat();
  return [...new Map(inTurn.map((guest) => [`${guest.name} ${guest.avatar}`, guest])).values()];
}

/**
 * March `id` as it stands: called what its Luma event is called, without
 * a year or a city at its end (marchNameOf()), and when that event says it is, so a name, a date or
 * a time changed on Luma reaches the pages without a deploy, within the
 * five minutes an event's public page is kept (getPublicEvent()), which its
 * guests are asked of too. Its name is as written (MARCHES) when Luma can't
 * say or gives none. Its date and times are as written when Luma can't say,
 * gives no start or end, or an end that isn't after its start, and in the
 * zone written where Luma names none. A march that's over is always as
 * written, as its name and date no longer move.
 */
export async function marchNow<Id extends MarchId>(id: Id): Promise<(typeof MARCHES)[Id]> {
  const march: (typeof MARCHES)[Id] = MARCHES[id];
  const written: March = march;
  if (written.signup === null) return march;
  const event = await inOrganisation(written.organisation, () => getPublicEvent(written.lumaEventId));
  if (!event) return march;
  const named = event.name === null ? march : marchNamed(march, marchNameOf(event.name));
  if (!event.startAt || !event.endAt || Date.parse(event.endAt) <= Date.parse(event.startAt)) return named;
  return marchAt(named, {
    startAt: event.startAt,
    endAt: event.endAt,
    timeZone: event.timeZone ?? written.timeZone,
  });
}

/** Each city's march, which the March to Freeze AI's form signs people up for, as it stands, as the form's words say it. */
export async function freezeMarchesNow(): Promise<FreezeMarches> {
  const said = await Promise.all(MARCH_CITIES.map(async ({ id, march }) => [id, marchSaid(await marchNow(march))]));
  return Object.fromEntries(said) as FreezeMarches;
}
