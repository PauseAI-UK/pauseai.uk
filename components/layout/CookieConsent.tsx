"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import styles from "./CookieConsent.module.css";

const GA_ID = "G-DLLRWZCYD7";
const GTM_ID = "GTM-K7P36Q7F";
// Where the choice is kept. The banner before this one asked about analytics
// alone, so its key's "accepted" doesn't cover the Ads tags and isn't read;
// its "declined" still stands.
const CONSENT_KEY = "pauseai-cookie-consent-v2";
const ANALYTICS_ONLY_CONSENT_KEY = "pauseai-cookie-consent";
// GA reads this global before every hit; setting it true stops gtag.js
// from sending any data, even after the script has loaded.
const GA_DISABLE_KEY = `ga-disable-${GA_ID}`;
// Where Google Ads' tag keeps its click identifiers when it can't use a cookie.
const ADS_STORAGE_KEY = "_gcl_ls";

/** Consent Mode v2's four signals, all set to the same choice. */
function consentSignals(choice: "granted" | "denied") {
  return {
    ad_storage: choice,
    analytics_storage: choice,
    ad_user_data: choice,
    ad_personalization: choice,
  };
}

type GAWindow = typeof window & {
  __gaLoaded?: boolean;
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
};

function setGADisabled(disabled: boolean) {
  (window as unknown as Record<string, unknown>)[GA_DISABLE_KEY] = disabled;
}

/**
 * Loads Google Tag Manager (which runs the Google Ads tags) and Google
 * Analytics, once someone has accepted. Consent Mode's default, everything
 * denied, goes first in the dataLayer, before any Google script, and the
 * acceptance follows it, so every tag reads the choice before it runs. On a
 * page that still has them after a refusal, it grants consent again.
 */
function loadGoogle() {
  const w = window as GAWindow;
  if (w.__gaLoaded) {
    w.gtag!("consent", "update", consentSignals("granted"));
    return;
  }
  w.__gaLoaded = true;

  w.dataLayer = w.dataLayer || [];
  w.gtag = function () {
    // gtag.js only executes commands pushed as an Arguments object
    // (it checks Object.prototype.toString === "[object Arguments]").
    // Pushing a rest-param array here silently disables all tracking.
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer!.push(arguments);
  };
  w.gtag("consent", "default", consentSignals("denied"));
  w.gtag("consent", "update", consentSignals("granted"));

  w.dataLayer.push({ "gtm.start": new Date().getTime(), event: "gtm.js" });
  w.gtag("js", new Date());
  w.gtag("config", GA_ID);

  // Each src is written out in full, so next.config.test.ts can check the
  // Content Security Policy allows it.
  const gtm = document.createElement("script");
  gtm.async = true;
  gtm.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
  document.head.appendChild(gtm);

  const ga = document.createElement("script");
  ga.async = true;
  ga.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(ga);
}

/** The host itself, then every parent domain a cookie could be set on: "www.pauseai.uk" gives ".www.pauseai.uk" and ".pauseai.uk" too. */
export function cookieDomains(hostname: string): string[] {
  const parts = hostname.split(".");
  const domains = [hostname];
  for (let i = 0; i < parts.length - 1; i++) {
    domains.push("." + parts.slice(i).join("."));
  }
  return domains;
}

/** Google Analytics' cookies (_ga, _ga_<id>, _gid) and Google Ads' (_gcl_au and the other _gcl_ ones). */
function isGoogleCookie(name: string) {
  return name.startsWith("_ga") || name === "_gid" || name.startsWith("_gcl_");
}

// Expire Google's cookies on the current host and every parent domain, and
// the Ads tag's copy in localStorage, so no identifier outlives a refusal.
// The DoubleClick cookie is on Google's own domain, out of this page's reach.
function clearGoogleCookies() {
  const domains = cookieDomains(location.hostname);
  document.cookie.split(";").forEach((cookie) => {
    const name = cookie.split("=")[0].trim();
    if (isGoogleCookie(name)) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
      domains.forEach((d) => {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; domain=${d}`;
      });
    }
  });
  try {
    localStorage.removeItem(ADS_STORAGE_KEY);
  } catch {
    // Storage is blocked, so there is nothing in it to clear.
  }
}

// localStorage throws in contexts where site data is blocked (e.g. some
// private-browsing modes, or cookies disabled) — a read/write shouldn't
// take down the whole consent effect.
function readConsent(): string | null {
  try {
    const consent = localStorage.getItem(CONSENT_KEY);
    if (consent) return consent;
    return localStorage.getItem(ANALYTICS_ONLY_CONSENT_KEY) === "declined" ? "declined" : null;
  } catch {
    return null;
  }
}

function writeConsent(value: string) {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // Best effort — if storage is blocked, the choice just won't persist.
  }
}

/** Opens the cookie banner. */
const CookieSettings = createContext<(() => void) | null>(null);

/**
 * Asks for consent to Google's cookies and loads Google Tag Manager and
 * Analytics only once someone accepts. The banner shows until a choice is
 * made, and again when a CookieSettingsLink inside it asks. With `analytics`
 * off (every build but the live site's, lib/analytics.server.ts) it does
 * neither, as on a page that opts out: there is nothing to consent to.
 */
export default function CookieConsent({ analytics, children }: { analytics: boolean; children: ReactNode }) {
  const [bannerOpen, setBannerOpen] = useState(false);

  useEffect(() => {
    if (!analytics || document.body.hasAttribute("data-no-analytics")) return;

    const consent = readConsent();
    if (consent === "accepted") {
      loadGoogle();
      return;
    }
    // Without an acceptance, any Google cookie was set before consent was
    // asked for, so it goes.
    setGADisabled(true);
    clearGoogleCookies();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, on load, from localStorage, which the server render couldn't read
    if (consent !== "declined") setBannerOpen(true);
  }, [analytics]);

  const openBanner = useCallback(() => {
    // Pages without analytics have no choice to make.
    if (analytics && !document.body.hasAttribute("data-no-analytics")) setBannerOpen(true);
  }, [analytics]);

  const accept = () => {
    writeConsent("accepted");
    setGADisabled(false);
    loadGoogle();
    setBannerOpen(false);
  };
  const decline = () => {
    writeConsent("declined");
    // Deny consent to any tags already running on this page and drop their cookies.
    setGADisabled(true);
    const w = window as GAWindow;
    w.gtag?.("consent", "update", consentSignals("denied"));
    clearGoogleCookies();
    setBannerOpen(false);
    // Moving within the site keeps the page, and any Google script on it,
    // running, so a page that loaded them loads afresh, without them. A
    // browser without the Navigation API keeps the page, with consent denied.
    if (w.__gaLoaded) window.navigation?.reload();
  };

  return (
    <CookieSettings.Provider value={openBanner}>
      {children}
      {bannerOpen && (
        <div className={styles.banner} role="dialog" aria-label="Cookie consent">
          <p className={styles.text}>
            ⁂ Can PauseAI UK use cookies? Google Analytics cookies show us how the site is used, and Google Ads cookies
            show us which of our adverts brought you here. We only set them if you accept. You can change your mind any
            time with Cookie settings at the foot of the page. See our <a href="/privacy">privacy policy</a>.
          </p>
          <div className={styles.actions}>
            <Button type="button" variant="primary" size="small" fit onClick={decline}>
              Decline
            </Button>
            <Button type="button" variant="primary" size="small" fit onClick={accept}>
              Accept
            </Button>
          </div>
        </div>
      )}
    </CookieSettings.Provider>
  );
}

/** The footer's link that opens the cookie banner. It goes inside CookieConsent. */
export function CookieSettingsLink() {
  const openBanner = useContext(CookieSettings)!;
  return (
    <a
      href="#"
      onClick={(e) => {
        e.preventDefault();
        openBanner();
      }}
    >
      Cookie settings
    </a>
  );
}
