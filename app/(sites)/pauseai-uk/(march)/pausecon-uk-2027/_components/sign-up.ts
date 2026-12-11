import { postJson } from "@/lib/ask-server";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-uk-2027";

/**
 * Sends the form to app/api/pausecon-uk-2027/sign-up and gives back its
 * answer. Throws when there's no answer to give: offline, or the server erred.
 */
export function sendPauseConSignUp(input: unknown): Promise<PauseConSignupResult> {
  return postJson("/api/pausecon-uk-2027/sign-up", input);
}
