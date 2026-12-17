import type { ReactNode } from "react";
import { site } from "@/lib/content/pauseai-uk/site";
import CookieConsent from "./CookieConsent";
import FooterYear from "./FooterYear";
import JsonLd from "./JsonLd";

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "PauseAI UK",
  url: site.url,
  logo: `${site.url}/pauseai-uk/images/favicon/web-app-manifest-512x512.png`,
  email: site.contactEmail,
  sameAs: [site.social.instagram, site.social.tiktok, site.social.x, site.social.facebook, site.social.youtube],
};

/**
 * What every PauseAI UK page has around it, first in the page's body: the
 * cookie consent, which loads analytics, once accepted, where
 * `analytics` is on (lib/analytics.server.ts), the organisation's details
 * for search engines, and the footer's year. Each of its sections' layouts
 * draws it, and its 404, so that Safe AI Alliance US's page, under the same root
 * layout, has none of it.
 */
export default function SiteChrome({ analytics, children }: { analytics: boolean; children: ReactNode }) {
  return (
    <>
      <CookieConsent analytics={analytics}>
        <JsonLd data={organizationJsonLd} />
        {children}
      </CookieConsent>
      <FooterYear />
    </>
  );
}
