import { postJson } from "@/lib/ask-server";
import type { NightsResult } from "@/lib/conferences/pausecon-nights";

/**
 * Sends the nights form to app/api/pausecon-london-2027/nights and gives
 * back its answer. Throws when there's no answer to give: offline, or the
 * server erred.
 */
export function sendPauseConNights(input: unknown): Promise<NightsResult> {
  return postJson("/api/pausecon-london-2027/nights", input);
}
