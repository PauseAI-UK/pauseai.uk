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

const pinned = new AsyncLocalStorage<Organisation>();

/** Does `work` for `organisation`, whatever request it's in or outside of. */
export function inOrganisation<T>(organisation: Organisation, work: () => Promise<T>): Promise<T> {
  return pinned.run(organisation, work);
}

/** The organisation of work outside both, which only the unit tests have (tests/vitest.setup.node.ts). */
let outsideRequests: Organisation | undefined;

/** Has work outside a request, not given an organisation, done for `organisation`, or throw for none. For the unit tests. */
export function setOrganisationOutsideRequests(organisation: Organisation | undefined): void {
  outsideRequests = organisation;
}

/**
 * The organisation the work in hand is for: the one given to
 * inOrganisation(), else the request's. Outside both, Next's error that
 * there's no request is thrown on.
 */
export async function currentOrganisation(): Promise<Organisation> {
  const given = pinned.getStore();
  if (given) return given;
  const { headers } = await import("next/headers");
  try {
    return organisationFor(requestHost(await headers()));
  } catch (error) {
    if (outsideRequests) return outsideRequests;
    throw error;
  }
}
