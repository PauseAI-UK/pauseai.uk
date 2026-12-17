import { onTestFinished, vi } from "vitest";
import { DEFAULT_ORGANISATION, type Organisation } from "@/lib/organisations";
import { inOrganisation, setOrganisationOutsideRequests } from "@/lib/server/organisation.server";
import { currentSite, type Site } from "@/lib/site-url.server";

/**
 * A site for a test to hand to what builds links: `organisation`'s, as a
 * build whose own address is `build` serves it. The address stays stubbed
 * (SITE_ORIGIN) until the test's vi.unstubAllEnvs().
 */
export function testSite(
  build = "https://pauseai.uk",
  organisation: Organisation = DEFAULT_ORGANISATION,
): Promise<Site> {
  vi.stubEnv("SITE_ORIGIN", build);
  return inOrganisation(organisation, currentSite);
}

/**
 * Has the rest of a test be what a request made to `organisation`'s address
 * on the live site does, as a page's, a Server Action's or a route's work
 * is: each organisation at its own address, and nothing giving the work its
 * organisation, as a job's run is given one (inOrganisation()), so it's
 * whose address the request was made to. Until the test ends.
 */
export function onLiveSiteAt(organisation: Organisation): void {
  vi.stubEnv("SITE_ORIGIN", DEFAULT_ORGANISATION.origin);
  vi.stubEnv("DEPLOY_CONTEXT", "production");
  setOrganisationOutsideRequests(organisation);
  onTestFinished(() => {
    vi.unstubAllEnvs();
    setOrganisationOutsideRequests(DEFAULT_ORGANISATION);
  });
}
