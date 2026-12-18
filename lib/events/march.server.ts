import "server-only";
import type { FeaturedGuest } from "@/lib/going";
import type { FreezeMarches } from "@/lib/content/safeai-us/march";
import { marchAt, MARCHES, marchSaid, type March, type MarchId } from "@/lib/marches";
import { inOrganisation } from "@/lib/server/organisation.server";
import { getEventGuestCount } from "@/lib/server/outside-services/luma-guests.server";
import { getEventGoing, getPublicEvent } from "@/lib/server/outside-services/luma-public.server";

// When a march is, how many are going to it, and who Luma features of them,
// for its page. A march's Luma event is counted with its organisation's key, named
// rather than read from the request, so a page that shows a count can be
// built ahead of time, and on every deploy, as reading a count joins no
// one, so a preview shows the real number.

/** How many are going to march `id`, as getEventGuestCount counts them: null when Luma can't say. */
export function marchSignupCount(id: MarchId): Promise<number | null> {
  const { organisation, lumaEventId } = MARCHES[id];
  return inOrganisation(organisation, () => getEventGuestCount(lumaEventId));
}

/** The guests Luma features for march `id`, as its page on luma.com shows them: none when Luma can't say. */
export async function marchGuests(id: MarchId): Promise<FeaturedGuest[]> {
  return (await getEventGoing(MARCHES[id].lumaEventId))?.guests ?? [];
}

/**
 * March `id` as it stands: when its Luma event says it is, so a date or a
 * time changed on Luma reaches the pages without a deploy, within the five
 * minutes an event's public page is kept (getPublicEvent()), which its
 * guests are asked of too. As written (MARCHES) when Luma can't say, gives
 * no start or end, or an end that isn't after its start; in the zone
 * written, where Luma names none; and always as written for a march that's
 * over, whose date no longer moves.
 */
export async function marchNow<Id extends MarchId>(id: Id): Promise<(typeof MARCHES)[Id]> {
  const march: (typeof MARCHES)[Id] = MARCHES[id];
  const written: March = march;
  if (written.signup === null) return march;
  const event = await getPublicEvent(written.lumaEventId);
  if (!event?.startAt || !event.endAt || Date.parse(event.endAt) <= Date.parse(event.startAt)) return march;
  return marchAt(march, {
    startAt: event.startAt,
    endAt: event.endAt,
    timeZone: event.timeZone ?? written.timeZone,
  });
}

/** The marches the March to Freeze AI's form signs people up for, as they stand, as its words say each (FreezeMarches). */
export async function freezeMarchesNow(): Promise<FreezeMarches> {
  const [sanFrancisco, london] = await Promise.all([marchNow("freeze-2027-02"), marchNow("uk-2027-04")]);
  return { sanFrancisco: marchSaid(sanFrancisco), london: marchSaid(london) };
}
