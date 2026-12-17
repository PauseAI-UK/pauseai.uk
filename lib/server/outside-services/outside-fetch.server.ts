import "server-only";
import { config } from "@/lib/server/config.server";
import type { Fake } from "@/lib/server/fixtures/fake";
import { OutsideFailure, type OutsideService } from "./outside-failure.server";

/**
 * How long a service has to answer, unless the call sets its own limit: well
 * within the 30 seconds Netlify gives a function, so that a run whose service
 * hangs gets to record its failure rather than being stopped mid-call.
 */
export const OUTSIDE_TIMEOUT_MS = 20_000;

/** A service, and its fake, which answers in its place in a fixture build (lib/server/fixtures/fakes/). */
export type Outside = { service: OutsideService; fake: Fake };

export type OutsideInit = RequestInit & {
  /**
   * For a URL someone typed: one whose host is or resolves to an internal
   * address, such as a loopback, private or link-local one, throws an
   * OutsideFailure of kind `refused`, and nothing is sent
   * (public-address.server.ts). It checks this URL only, so a caller that
   * sets it also asks for `redirect: "manual"` and checks each redirect's.
   */
  publicOnly?: boolean;
  /**
   * For a site whose answer can carry more headers than fetch takes (16 KB),
   * as some news sites' cookies and policies do: room for 128 KB.
   */
  largeHeaders?: boolean;
};

/**
 * fetch() for calls to outside services (Luma, Airtable, postcodes.io, ...). With
 * DATA_FIXTURES=1 the service's fake answers instead, unless it's one of
 * config.realServices, or the storyboard flow has made the service fail (lib/server/fixtures/failing-services.ts), so a test build
 * renders the same data every time and works offline (docs/testing.md).
 * The calling code still parses the response, so it is exercised either way.
 * A service that can't be reached, or doesn't answer in time, throws an
 * OutsideFailure for the service, of kind `unreachable` or `timeout`. An
 * answer that isn't ok is returned, for the binding to say what kind of
 * refusal it is.
 */
export async function outsideFetch({ service, fake }: Outside, url: string, init: OutsideInit = {}): Promise<Response> {
  const { publicOnly = false, largeHeaders = false, ...request } = init;
  if (config.fixtures && !config.realServices.includes(service)) {
    // The storyboard flow's database, for the fakes that keep what they're sent, one set each flow, and the
    // services it has made fail or holds. Imported here, as they read Node's files, so a component that renders on
    // fixture data in the browser doesn't load them.
    const { flowDatabase } = await import("../flow-database.server");
    const { failingResponse } = await import("@/lib/server/fixtures/failing-services");
    const { whileHeld } = await import("@/lib/server/fixtures/held-services");
    const scope = await flowDatabase();
    const parsed = new URL(url);
    await whileHeld(parsed.hostname, scope);
    return (
      failingResponse(parsed.hostname, scope) ??
      fake(parsed, request, scope) ??
      new Response("No fixture for this URL", { status: 404 })
    );
  }
  // Imported here, as it reads Node's DNS, so a component that renders on fixture data in the browser doesn't load it.
  const { isPublicHost } = await import("./public-address.server");
  if (publicOnly && !(await isPublicHost(new URL(url).hostname))) {
    // It is never asked, so asking again would only refuse it again.
    throw new OutsideFailure(service, "refused", { asked: url, message: `${url} isn't on the public internet` });
  }
  return answer(service, url, request, largeHeaders);
}

/** The statuses whose answer has no body, which a Response can't be made with one. */
const NO_BODY = [204, 205, 304];

/**
 * The service's answer, whatever its status, or an OutsideFailure for none.
 * Its body is read whole here, within the same time limit, so a connection
 * that drops or stalls partway fails as the service's, as one that never
 * answers does, and a binding can read the body without a failure of its own.
 */
async function answer(
  service: OutsideService,
  url: string,
  init: RequestInit,
  largeHeaders: boolean,
): Promise<Response> {
  try {
    const signal = init.signal ?? AbortSignal.timeout(OUTSIDE_TIMEOUT_MS);
    // Node's fetch takes a pool as `dispatcher`, which RequestInit doesn't name.
    // Imported here, as it's Node's, so a component that renders on fixture data in the browser doesn't load it.
    const pool = largeHeaders ? { dispatcher: (await import("./large-header-pool.server")).largeHeaderPool } : {};
    const res = await fetch(url, { ...init, ...pool, signal } as RequestInit);
    const body = NO_BODY.includes(res.status) ? null : await res.arrayBuffer();
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw new OutsideFailure(service, timedOut ? "timeout" : "unreachable", { cause: error });
  }
}
