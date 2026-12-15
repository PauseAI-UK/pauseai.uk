import "server-only";
import { notValue, valuesOf, type Params } from "@/lib/list-params";
import { query } from "@/lib/server/db.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { unknownValues, type Known } from "@/lib/server/stored-filters.server";
import type { LoadedOf } from "@/lib/staff-lists";
import { contactState } from "./contact-permissions";
import { SUPPORTERS_LIST } from "./supporters-list";
import { MP_CHOICES } from "./mp-choices.server";
import { supporterBadges } from "./records.server";
import { ANY_MP } from "./supporters";

// What's wrong with a filter of the supporters list that was kept, a
// broadcast's or a saved one (lib/server/stored-filters.server.ts).

/** What each of the supporters list's parameters its feature loads can be. */
async function loadedValues(params: Params): Promise<Known<LoadedOf<typeof SUPPORTERS_LIST.values>>> {
  const plain = (name: string) => valuesOf(params[name]).map((value) => notValue(value).value);
  const [activity, found, campaigns, mps] = await Promise.all([
    supporterBadges(),
    query<{ id: string }>("SELECT id FROM luma_events WHERE id = ANY($1)", [plain("event")]),
    query<{ slug: string }>("SELECT slug FROM campaigns WHERE slug = ANY($1)", [valuesOf(params.campaign)]),
    query<{ id: string }>(`SELECT p.id::text AS id FROM (${MP_CHOICES}) p WHERE p.id::text = ANY($1)`, [plain("mp")]),
  ]);
  return {
    activity,
    contact: plain("contact").filter((value) => value.split(" ").every((part) => contactState(part))),
    event: found.map((row) => row.id),
    campaign: campaigns.map((row) => row.slug),
    mp: [ANY_MP, ...mps.map((row) => row.id)],
  };
}

/**
 * What a kept filter of the supporters list names that the site no longer
 * knows, or the organisation doesn't have, each value as
 * "<parameter>=<value>": none, for one that can be run as it was chosen.
 */
export async function supportersFilterProblems(filter: { params: Params }): Promise<string[]> {
  return unknownValues(SUPPORTERS_LIST, filter.params, await currentOrganisation(), await loadedValues(filter.params));
}
