import "server-only";
import type { Reported } from "@/lib/problems";
import { problem } from "@/lib/server/problems.server";

// Sending something a run has taken to send, a letter, a relay, an answer,
// with care for the ways it goes wrong, which pull opposite ways. Before it
// went, nothing was sent, so it's put back to go next time. Once it went,
// or may have, it mustn't go twice, so it's left as taken, for a person to
// check. Each is reported as a problem, the caller's own for what it was
// sending.

/**
 * The three problems of sending one thing: it never went and was put back;
 * it went, and that couldn't be recorded; or its send broke off with no
 * answer, so it may have gone. After either of the last two it's left as
 * taken.
 */
export type SendProblems = { notSentYet: Reported; sentUnrecorded: Reported; mayHaveGone: Reported };

/**
 * What sending it came to: it went, `recorded` or not; or what `send` or
 * `putBack` said of one that didn't, or of one that may have.
 */
export type SentWithCare<Unsent> = { sent: true; recorded: boolean } | Unsent;

/**
 * What `send` says became of what it was sending (sendWithCare): `went`,
 * with what `record` needs; `unsent`, with what's said of one that didn't
 * go; or `mayHaveGone`, with what's said of one whose send broke off with
 * no answer (UnsentEmail in email.server.ts).
 */
export type CarefulSend<Went, Unsent> = { went: Went } | { unsent: Unsent } | { mayHaveGone: Unsent };

/**
 * Sends something with `send`, then records that it went with `record`.
 *
 * - `send` says what became of it (CarefulSend). One `unsent` didn't go and
 *   needn't be reported: held, skipped, left to wait. One that `mayHaveGone`
 *   is reported as `mayHaveGone` and left as it was taken, never put
 *   back, as trying again could send it twice. Whatever `send` throws,
 *   nothing went (send in email.server.ts never throws once it has):
 *   that's reported as `notSentYet`, and `putBack` puts it back to try
 *   again and says what became of it.
 * - `record` marks it sent. If it throws, that's reported as
 *   `sentUnrecorded` and it's left as it was taken, never sent twice.
 */
export async function sendWithCare<Went, Unsent>(steps: {
  problems: SendProblems;
  send(): Promise<CarefulSend<Went, Unsent>>;
  record(went: Went): Promise<unknown>;
  putBack(): Promise<Unsent>;
}): Promise<SentWithCare<Unsent>> {
  let outcome: CarefulSend<Went, Unsent>;
  try {
    outcome = await steps.send();
  } catch (error) {
    problem(steps.problems.notSentYet, error);
    return steps.putBack();
  }
  if ("unsent" in outcome) return outcome.unsent;
  if ("mayHaveGone" in outcome) {
    problem(steps.problems.mayHaveGone);
    return outcome.mayHaveGone;
  }
  try {
    await steps.record(outcome.went);
  } catch (error) {
    problem(steps.problems.sentUnrecorded, error);
    return { sent: true, recorded: false };
  }
  return { sent: true, recorded: true };
}
