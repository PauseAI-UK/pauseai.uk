import "server-only";

// When the work in hand has to be done by: what a binding asks before it
// asks a service again (OutsideBinding.ask()), so it never waits past it.
// Whatever starts the work sets it (within(), in ./deadlines.server.ts), as
// a job's call does, which Netlify stops at 30 seconds. It's found through
// this module, which deadlines.server.ts registers itself with as it loads,
// as the bindings are bundled for the browser in the gallery's tests, where
// there's no async_hooks.

let findDeadline: () => number | undefined = () => undefined;

/** Tells deadline() where to find the work's deadline: deadlines.server.ts, as it loads. */
export function registerDeadlines(find: () => number | undefined): void {
  findDeadline = find;
}

/** When the work in hand has to be done by, as a time in milliseconds, or undefined where nothing set one. */
export function deadline(): number | undefined {
  return findDeadline();
}
