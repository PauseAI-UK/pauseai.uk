import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Organisation } from "@/lib/organisations";
import { organisationFor, requestHost } from "@/lib/site-hosts";

// Which organisation the work in hand is for (lib/organisations.ts), which
// every query is limited to (lib/server/db.server.ts). A request's is the
// one whose address it was made to. Work outside a request, such as a
// scheduled job's run or a webhook's call once it's known whose it is, is
// given its own with inOrganisation(), which follows it across awaits. Its
// own module, so code can ask without importing the database.

/**
 * Where the organisation given to work is held: on the global object, not
 * in this module. Next bundles instrumentation.ts, whose keeper of problems
 * asks whose one is (lib/oversight/errors-seen.server.ts), apart from the
 * pages and routes that give it, and each has a copy of this module.
 */
const PINNED = Symbol.for("pauseai.uk organisation given");
const held = globalThis as { [PINNED]?: AsyncLocalStorage<Organisation> };
const pinned = (held[PINNED] ??= new AsyncLocalStorage<Organisation>());

/** Does `work` for `organisation`, whatever request it's in or outside of. */
export function inOrganisation<T>(organisation: Organisation, work: () => Promise<T>): Promise<T> {
  return pinned.run(organisation, work);
}

/** The organisation given to inOrganisation() for the work in hand, if any. */
export function givenOrganisation(): Organisation | undefined {
  return pinned.getStore();
}

/**
 * The organisation of the request in hand, by its address, and by `path`
 * on an address that serves both sites (organisationFor()); none outside
 * a request.
 */
export async function requestOrganisation(path?: string): Promise<Organisation | undefined> {
  const [{ headers }, { unstable_rethrow: rethrowNexts }] = await Promise.all([
    import("next/headers"),
    import("next/navigation"),
  ]);
  try {
    return organisationFor(requestHost(await headers()), path);
  } catch (error) {
    // While a page is built ahead of time, asking for the request's headers is how Next learns the page needs
    // a request: its own error for that goes on up, so the page is drawn for each request instead.
    rethrowNexts(error);
    // Outside a request: there's no address to go by.
    return undefined;
  }
}

/** The organisation of work outside both, which only the unit tests have (tests/vitest.setup.node.ts). */
let outsideRequests: Organisation | undefined;

/** Has work outside a request, and not given an organisation, done for `organisation`, or for none. For the unit tests. */
export function setOrganisationOutsideRequests(organisation: Organisation | undefined): void {
  outsideRequests = organisation;
}

/**
 * The organisation the work in hand is for: the one given to
 * inOrganisation(), else the request's. Throws outside both.
 */
export async function currentOrganisation(): Promise<Organisation> {
  const found = pinned.getStore() ?? (await requestOrganisation()) ?? outsideRequests;
  if (!found)
    throw new Error("No organisation: this work is outside a request, and wasn't given one with inOrganisation()");
  return found;
}
