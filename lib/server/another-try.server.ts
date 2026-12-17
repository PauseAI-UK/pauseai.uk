import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

// Whether the job's call in hand will be followed by another try of the job
// if its run goes wrong only in ways that pass by themselves, and whether
// it was: the background function that runs every job says the first
// (netlify/functions/run-job-background), the import log decides the
// second as it keeps the run (asRun in ./import-runs.server.ts), and the
// job's route tells the background function, which waits and calls again.
// Its own module, as the import log is loaded only on the server.

type Try = { comes: boolean; triedAgain: boolean };

const tries = new AsyncLocalStorage<Try>();

/**
 * Does `work`, a job's call, with another try to come if `comes`: what it
 * gave or threw, and whether a run it kept is to be tried again.
 */
export async function withAnotherTry<T>(
  comes: boolean,
  work: () => Promise<T>,
): Promise<{ triedAgain: boolean; outcome: PromiseSettledResult<T> }> {
  const held: Try = { comes, triedAgain: false };
  const [outcome] = await tries.run(held, () => Promise.allSettled([work()]));
  return { triedAgain: held.triedAgain, outcome };
}

/**
 * Takes the try that comes after this call, for a run that went wrong in
 * ways that pass by themselves, so the job's route asks for it: whether
 * one comes.
 */
export function takeAnotherTry(): boolean {
  const held = tries.getStore();
  if (!held?.comes) return false;
  held.triedAgain = true;
  return true;
}
