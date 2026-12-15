import "server-only";
import { OutsideBinding, REDIRECTS } from "./outside-binding.server";
import { googleMapsFake } from "@/lib/server/fixtures/fakes/places";

// Google Maps' short links (maps.app.goo.gl), which are only redirects to a
// full link, and say nothing of the place till they're followed. A browser
// can't see where another site's redirect leads, so the server asks.

class GoogleMaps extends OutsideBinding {
  readonly service = "google-maps";
  readonly hosts = ["maps.app.goo.gl"];
  readonly fake = googleMapsFake;
  readonly keyFrom = null;
}

const googleMaps = new GoogleMaps();

/**
 * Where a link leads: the address its redirect gives, read rather than
 * followed, so the caller decides whether to go on, and nothing is fetched
 * from wherever it leads. Null for a link that leads nowhere, which Google
 * answers 404, as it does a short link mistyped: that's the link's fault, not
 * Google's.
 */
export async function whereLinkLeads(url: string): Promise<string | null> {
  const ask = { asked: url, redirect: "manual", answers: [...REDIRECTS, 404] } as const;
  const res = await googleMaps.ask(url, ask);
  return (await googleMaps.redirect(res, url, ask))?.href ?? null;
}
