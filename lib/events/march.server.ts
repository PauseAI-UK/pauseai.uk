import "server-only";
import type { FeaturedGuest } from "@/lib/going";
import { MARCHES, type MarchId } from "@/lib/marches";
import { inOrganisation } from "@/lib/server/organisation.server";
import { getEventGuestCount } from "@/lib/server/outside-services/luma-guests.server";
import { getEventGoing } from "@/lib/server/outside-services/luma-public.server";

// How many are going to a march, and who Luma features of them, for its
// page. A march's Luma event is counted with its organisation's key, named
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
