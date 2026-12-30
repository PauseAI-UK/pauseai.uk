// PauseAI UK's marches, as its marches' pages
// (app/(sites)/pauseai-uk/(march)/) name them: `march` is the next one,
// whose page is the sign-up, and `novemberMarch` the one before, whose page
// is a record of it. Their facts are in MARCHES (lib/marches.ts).
import { MARCHES, type March } from "@/lib/marches";
import { site } from "./site";

/** The march of 21 November 2026, a record of it now it's over. */
export const novemberMarch = MARCHES["uk-2026-11"];

/** The next march, 13 March 2027 in London. Its route isn't settled. */
export const march = MARCHES["uk-2027-04"];

/** What the march banner says (components/layout/MarchBanner.tsx), where it leads, and when it goes. */
export type MarchBannerSays = { name: string; when: string; href: string; until: string };

/**
 * The next march's banner. It says the march as it's written (MARCHES), not
 * as Luma has it now (marchNow()), as it's on every public page, and asking
 * Luma would have each of them rebuilt every few minutes. Its link has a tag,
 * so its sign-ups can be counted (docs/march-links.md).
 */
export const marchBanner: MarchBannerSays = {
  name: march.name,
  when: `${march.dateShort} · ${march.city}`,
  href: `${march.path}?utm_source=bn`,
  until: march.endAt,
};

/**
 * schema.org Event data for a march's page, so search engines can show it
 * as an event (https://developers.google.com/search/docs/appearance/structured-data/event).
 * Its place is where it starts, or London alone while the route isn't settled.
 */
export function marchEventJsonLd(of: March): Record<string, unknown> {
  const start = of.route?.start;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: of.name,
    startDate: of.startAt,
    endDate: of.endAt,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: {
      "@type": "Place",
      name: start ? start.name : "London",
      address: {
        "@type": "PostalAddress",
        ...(start && { streetAddress: start.name, postalCode: start.postcode }),
        addressLocality: "London",
        addressCountry: "GB",
      },
    },
    image: [`${site.url}${of.image}`],
    description:
      "Thousands of people across the UK believe that companies will soon build superintelligent AI that they cannot control.",
    organizer: { "@type": "Organization", name: "PauseAI UK", url: site.url },
    offers: {
      "@type": "Offer",
      url: of.lumaUrl,
      price: "0",
      priceCurrency: "GBP",
      availability: "https://schema.org/InStock",
    },
    url: `${site.url}${of.path}/`,
  };
}
