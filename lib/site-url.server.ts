import "server-only";

// Every absolute URL on this site, for a link in an email or a redirect,
// comes from siteUrl(). Oxlint keeps the other ways of finding the site's
// address out of the rest of the code (SITE_URL_RULE in oxlint.config.mts).

import { headers } from "next/headers";
import { addressOn, apiAddressOn, DEFAULT_ORGANISATION, type Organisation } from "@/lib/organisations";
import { config } from "@/lib/server/config.server";
import { knownOrganisation } from "@/lib/server/organisation.server";
import { organisationFor, requestHost } from "@/lib/site-hosts";

/**
 * The organisation a link is for: the one the work in hand is known to be
 * for (knownOrganisation()), else the one whose address `request` was made
 * to, else the one any address works as. The request's Host only chooses
 * among the organisations' own addresses, so whoever sets it gets a link
 * to one of them and nowhere else.
 */
function linkOrganisation(request: Request | undefined): Organisation {
  const known = knownOrganisation();
  if (known) return known;
  if (!request) return DEFAULT_ORGANISATION;
  return organisationFor(requestHost(request.headers), new URL(request.url).pathname);
}

/**
 * An absolute URL on this site, at the organisation's address
 * (linkOrganisation()), built from the deploy's own address, fixed at build
 * time (SITE_ORIGIN in next.config.ts): pauseai.uk in production, where
 * another organisation's is its own origin (addressOn()). Never from the
 * request. On Netlify its URL has the main--pauseaiuk.netlify.app host,
 * where none of the pauseai.uk cookies are, and whoever sends it can set
 * its Host, so a login link built from it could hand them the token. Only
 * a local build, which Netlify didn't make, uses the request's origin, so
 * there, without a request (a Server Action's), it can't say.
 */
export function siteUrl(path: string, request: Request | undefined): URL {
  const url = siteUrlIfKnown(path, request);
  if (!url) throw new Error("This build doesn't know its own address: SITE_ORIGIN isn't set");
  return url;
}

/** The same, or undefined where this build can't say, for a link that can do without. */
export function siteUrlIfKnown(path: string, request: Request | undefined): URL | undefined {
  const build = config.siteOrigin;
  if (!build) return config.localBuild && request ? new URL(path, request.url) : undefined;
  return new URL(path, addressOn(linkOrganisation(request), build, config.production));
}

/**
 * This deploy's address that serves the API's routes (servesApi()), the
 * jobs' among them, whichever organisation the work in hand is for:
 * pauseai.uk in production, and a deploy preview's own. Undefined where
 * this build can't say, as siteUrlIfKnown() is.
 */
export function apiAddressIfKnown(): string | undefined {
  const build = config.siteOrigin;
  return build && apiAddressOn(build, config.production);
}

/**
 * For a Server Action, which has no request of its own: one standing for it
 * on a local build, at the address it was called on, from its Host, so a link
 * it emails can be built there as a route's is. Undefined anywhere else, where
 * the deploy's own address is used and the Host is never trusted.
 */
export async function actionRequest(): Promise<Request | undefined> {
  if (!config.localBuild) return undefined;
  const host = (await headers()).get("host");
  return host ? new Request(`http://${host}/`) : undefined;
}
