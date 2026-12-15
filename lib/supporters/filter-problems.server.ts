import "server-only";
import { notValue, valuesOf, type Params } from "@/lib/list-params";
import { NATIONS as COUNTRIES } from "@/lib/politicians/filters";
import { query } from "@/lib/server/db.server";
import { unknownValues, type Known } from "@/lib/server/stored-filters.server";
import { DASHBOARD_WINDOWS } from "@/lib/time-windows";
import { contactState } from "./contact-permissions";
import { SUPPORTERS_LIST } from "./supporters-list";
import { MP_CHOICES } from "./mp-choices.server";
import { ANY_MP, NEAR_MILES, SUPPORTER_BADGES } from "./supporters";

// What's wrong with a filter of the supporters list that was kept, a
// broadcast's or a saved one (lib/server/stored-filters.server.ts).

/** What each of the supporters list's parameters can be. */
async function supporterValues(params: Params): Promise<Known<(typeof SUPPORTERS_LIST.choosing)[number]>> {
  const plain = (name: string) => valuesOf(params[name]).map((value) => notValue(value).value);
  const [found, campaigns, mps] = await Promise.all([
    query<{ id: string }>("SELECT id FROM luma_events WHERE id = ANY($1)", [plain("event")]),
    query<{ slug: string }>("SELECT slug FROM campaigns WHERE slug = ANY($1)", [valuesOf(params.campaign)]),
    query<{ id: string }>(`SELECT p.id::text AS id FROM (${MP_CHOICES}) p WHERE p.id::text = ANY($1)`, [plain("mp")]),
  ]);
  return {
    q: "any",
    activity: SUPPORTER_BADGES,
    contact: plain("contact").filter((value) => value.split(" ").every((part) => contactState(part))),
    event: found.map((row) => row.id),
    campaign: campaigns.map((row) => row.slug),
    wrote: ["no"],
    nation: COUNTRIES,
    mp: [ANY_MP, ...mps.map((row) => row.id)],
    near: "any",
    within: NEAR_MILES.map(String),
    first: DASHBOARD_WINDOWS.map(String),
    registered: DASHBOARD_WINDOWS.map(String),
    unsubscribed: DASHBOARD_WINDOWS.map(String),
  };
}

/**
 * What a kept filter of the supporters list names that the site no longer
 * knows, each value as "<parameter>=<value>": none, for one that can be run
 * as it was chosen.
 */
export async function supportersFilterProblems(filter: { params: Params }): Promise<string[]> {
  return unknownValues(SUPPORTERS_LIST, filter.params, await supporterValues(filter.params));
}
