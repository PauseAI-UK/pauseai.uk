import "server-only";

// Every absolute URL on this site, for a link in an email or a redirect,
// comes from a Site. Oxlint keeps the other ways of finding the site's
// address out of the rest of the code (SITE_URL_RULE in oxlint.config.mts).

import { headers } from "next/headers";
import { unstable_rethrow as rethrowNexts } from "next/navigation";
import { addressOn, apiAddressOn, type Organisation } from "@/lib/organisations";
import { config } from "@/lib/server/config.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { organisationFor, requestHost } from "@/lib/site-hosts";

/**
 * An organisation's site as this deploy serves it: whose it is, and the
 * whole address of each of its pages (addressOn()). On the live site that's
 * the organisation's own origin. On any other build it's the deploy's own
 * address, fixed at build time (SITE_ORIGIN in next.config.ts), or the one
 * a build on fixture data serves the organisation at.
 * Never from a request's URL or Host on a build Netlify made: its URL has
 * the main--pauseaiuk.netlify.app host, where none of the pauseai.uk cookies
 * are, and whoever sends it can set its Host, so a login link built from it
 * could hand them the token.
 *
 * Only this module makes one, from the work in hand (currentSite()) or the
 * request in hand (siteOf()), so what builds a link is handed the site it's
 * for, and none is ever to an organisation nobody named.
 */
class DeploySite {
  /** The address of its pages on this deploy, without a path. */
  private readonly address: string;

  constructor(
    /** Whose site it is. */
    readonly organisation: Organisation,
    build: string,
  ) {
    this.address = addressOn(organisation, build, config.production);
  }

  /** The whole address of `path` on it, for a link in an email or a redirect. */
  url(path: string): URL {
    return new URL(path, this.address);
  }
}

/** An organisation's site as this deploy serves it (DeploySite). */
export type Site = DeploySite;

const UNKNOWN = "This build doesn't know its own address: SITE_ORIGIN isn't set";

/**
 * A local build's own address, which nothing sets: the one the request in
 * hand was made to, from its Host. None outside a request, or on a build
 * Netlify made, where the Host is never trusted.
 */
async function localAddress(): Promise<string | undefined> {
  if (!config.localBuild) return undefined;
  try {
    const host = (await headers()).get("host");
    return host ? `http://${host}` : undefined;
  } catch (error) {
    // While a page is built ahead of time, asking for the request's headers is how Next learns the page needs
    // a request: its own error for that goes on up.
    rethrowNexts(error);
    // Outside a request: there's no address to go by.
    return undefined;
  }
}

/**
 * The site of the organisation the work in hand is for
 * (currentOrganisation()): a page's, a Server Action's, a route's or a
 * job's. Throws where that's unknown, or on a build that can't say its own
 * address, as a local one can't outside a request.
 */
export async function currentSite(): Promise<Site> {
  const organisation = await currentOrganisation();
  const build = config.siteOrigin ?? (await localAddress());
  if (!build) throw new Error(UNKNOWN);
  return new DeploySite(organisation, build);
}

/**
 * The site of the organisation `request` was made to, by its address
 * (organisationFor()): for the proxy alone (proxy.ts), which runs before
 * there's a page, an action or a route to ask currentSite(). Its Host only
 * chooses among the organisations' own addresses, so whoever sets it gets a
 * link to one of them and nowhere else.
 */
export function siteOf(request: Request): Site {
  const asked = new URL(request.url);
  const build = config.siteOrigin ?? (config.localBuild ? asked.origin : undefined);
  if (!build) throw new Error(UNKNOWN);
  return new DeploySite(organisationFor(requestHost(request.headers), asked.pathname), build);
}

/**
 * This deploy's address that serves the API's routes (servesApi()), the
 * jobs' among them, whichever organisation the work in hand is for:
 * pauseai.uk in production, and a deploy preview's own. Undefined where
 * this build can't say, as a local one can't.
 */
export function apiAddressIfKnown(): string | undefined {
  const build = config.siteOrigin;
  return build && apiAddressOn(build, config.production);
}
