import type { Body } from "@/lib/politician-houses";

/**
 * The hosts each body serves its members' photos from: Parliament's
 * Members API, the Scottish Parliament's picture library, the Senedd's and
 * the NI Assembly's own sites. A body's definition has them as its
 * `photoHosts` (./body-definition.ts), and its list's photos are kept only
 * from them (photoAddress in ./import-changes.ts). They're here, apart
 * from the rest of each definition, as next.config.ts reads them, and it
 * loads before the site's `@/` imports resolve, so this file imports
 * nothing but a type.
 */
export const BODY_PHOTO_HOSTS: Record<Body, readonly string[]> = {
  parliament: ["members-api.parliament.uk"],
  "scottish-parliament": ["scottishparliament.chorus-mk.thirdlight.com", "scottishparliament.thirdlight.com"],
  senedd: ["business.senedd.wales"],
  "ni-assembly": ["aims.niassembly.gov.uk"],
};

/**
 * Every body's photo hosts, which a politician's page shows a photo from
 * by way of next/image (PoliticianDetails), so the image CDN keeps a copy
 * at the size shown. next.config.ts lets next/image fetch from them, and
 * lists them in the CSP's img-src. A fixture build shows a stand-in
 * instead (STAND_IN_PHOTO).
 */
export const POLITICIAN_PHOTO_HOSTS: readonly string[] = Object.values(BODY_PHOTO_HOSTS).flat();

/**
 * A politician's photo in a fixture build (getPolitician): a stand-in, as
 * the made-up politicians' photos, at their made-up IDs, aren't on their
 * bodies' sites.
 */
export const STAND_IN_PHOTO = "/shared/images/stand-in-portrait.svg";
