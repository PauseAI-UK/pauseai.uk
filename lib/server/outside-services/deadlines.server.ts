import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { registerDeadlines } from "./time-left.server";

// Where the work in hand's deadline is kept, so a binding finds it from
// anywhere in the work without being handed it: Node's AsyncLocalStorage,
// which follows the work across awaits. Its own module, as the bindings are
// bundled for the browser (./time-left.server.ts).

const deadlines = new AsyncLocalStorage<number>();

/** Does `work` with `ms` to do it in, or less, where the work it's part of has less. */
export function within<T>(ms: number, work: () => Promise<T>): Promise<T> {
  const outer = deadlines.getStore();
  const until = Date.now() + ms;
  return deadlines.run(outer === undefined ? until : Math.min(until, outer), work);
}

registerDeadlines(() => deadlines.getStore());
