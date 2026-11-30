import "server-only";
import type { Params } from "@/lib/list-params";
import { unknownValues } from "@/lib/server/stored-filters.server";
import { DASHBOARD_WINDOWS } from "@/lib/time-windows";
import { changeChoices } from "./audit-log.server";

/**
 * What a saved filter of the audit log names that the site no longer knows,
 * each value as "<parameter>=<value>" (lib/server/stored-filters.server.ts):
 * none, for one that can be run as it was chosen.
 */
export async function changesFilterProblems(filter: { params: Params }): Promise<string[]> {
  const { actors, actions } = await changeChoices(true);
  return unknownValues(filter.params, {
    q: "any",
    actor: actors,
    action: actions,
    when: DASHBOARD_WINDOWS.map(String),
  });
}
