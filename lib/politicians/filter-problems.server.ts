import "server-only";
import { ASK_STATUSES, INVITED, NEVER_ASKED, REPLIED } from "@/lib/asks/asks";
import { pairedValue, valuesOf, type Params } from "@/lib/list-params";
import { POLITICIAN_FLAGS } from "@/lib/politician-flags";
import { query } from "@/lib/server/db.server";
import { unknownValues, type Known } from "@/lib/server/stored-filters.server";
import type { Picked } from "@/lib/stored-filters";
import { DASHBOARD_WINDOWS } from "@/lib/time-windows";
import { COUNTRIES, EMAIL_STATES, HOUSES, PERSON_STATUSES } from "./filters";
import { POLITICIANS_LIST } from "./list-search";

// What's wrong with a filter of the politicians list that was kept, a
// mailing's or a saved one (lib/server/stored-filters.server.ts).

/** What each of the politicians list's parameters can be. */
async function politicianValues(params: Params): Promise<Known<(typeof POLITICIANS_LIST.choosing)[number]>> {
  const [parties, asks] = await Promise.all([
    query<{ party: string }>("SELECT DISTINCT party FROM politicians WHERE party <> ''"),
    query<{ slug: string; kind: keyof typeof ASK_STATUSES }>("SELECT slug, kind FROM asks"),
  ]);
  // An answer is one its ask's kind allows, paired with it (pairedValue()); one not paired is the first ask's, or any.
  const ways = (kind?: keyof typeof ASK_STATUSES) => [
    ...(kind ? ASK_STATUSES[kind] : Object.values(ASK_STATUSES).flat()),
    REPLIED,
    INVITED,
    NEVER_ASKED,
  ];
  const chosen = valuesOf(params.ask).flatMap((slug) => asks.filter((one) => one.slug === slug));
  const first = asks.find((one) => one.slug === valuesOf(params.ask)[0]);
  return {
    q: "any",
    house: HOUSES,
    status: [...PERSON_STATUSES, "any"],
    party: parties.map((row) => row.party),
    flag: POLITICIAN_FLAGS,
    nation: COUNTRIES,
    email: EMAIL_STATES,
    ask: asks.map((one) => one.slug),
    answer: [...ways(first?.kind), ...chosen.flatMap((ask) => ways(ask.kind).map((way) => pairedValue(ask.slug, way)))],
    mailed: asks.map((one) => one.slug),
    agreed: DASHBOARD_WINDOWS.map(String),
  };
}

/** Those ticked who aren't politicians any more, such as one deleted when Airtable lost them, as "person=<id>". */
async function pickedProblems(ids: number[]): Promise<string[]> {
  const rows = await query<{ id: number }>("SELECT id::int AS id FROM politicians WHERE id = ANY($1::bigint[])", [ids]);
  const there = new Set(rows.map((row) => row.id));
  return ids.filter((id) => !there.has(id)).map((id) => `person=${id}`);
}

/**
 * What a kept filter of the politicians list names that the site no longer
 * knows: each value as "<parameter>=<value>", or, of those ticked, each as
 * "person=<id>". None, for one that can be run as it was chosen.
 */
export async function politiciansFilterProblems(filter: { params: Params; picked?: Picked }): Promise<string[]> {
  if (filter.picked) return pickedProblems(filter.picked.ids);
  return unknownValues(POLITICIANS_LIST, filter.params, await politicianValues(filter.params));
}
