import type { NextConfig } from "next";
import { EVENT_IMAGE_HOSTS } from "@/lib/event-image-hosts";
import { POLITICIAN_PHOTO_HOSTS } from "@/lib/politicians/photo-hosts";
import { CHECKOUT_HEADER, FIXTURE_HOST_HEADER, TREE_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import { PAUSEAI_UK_FILES, ALLIANCE_FILES, ALLIANCE_HOST_PATTERN, ALLIANCE_ORIGIN } from "@/lib/site-hosts";

// March to Freeze AI's addresses (lib/site-hosts.ts), which get their own headers.
const ON_ALLIANCE = [{ type: "host" as const, value: ALLIANCE_HOST_PATTERN }];

// A build on fixture data answers as an organisation's address when a
// request's header names it (FIXTURE_HOST_HEADER, requestHost() in
// lib/site-hosts.ts): the same headers there. No other build
// reads the header.
const FIXTURES = process.env.DATA_FIXTURES === "1";
const AS_ALLIANCE = [{ type: "header" as const, key: FIXTURE_HOST_HEADER, value: ALLIANCE_HOST_PATTERN }];
/** The ways a request can be to March to Freeze AI's address: each a condition on its own. */
const ALLIANCE_REQUESTS = FIXTURES ? [ON_ALLIANCE, AS_ALLIANCE] : [ON_ALLIANCE];
/** A request that's to none of them. */
const NOT_ALLIANCE = ALLIANCE_REQUESTS.flat();

/**
 * A Permissions-Policy of one of PauseAI UK's pages, `path` as its address
 * has it, at that path and at the page's in the app (proxy.ts). Next's own
 * server matches a header's source to the address asked for, and Netlify
 * matches its redirects to the address the proxy made, so a header may be
 * matched to either, and each is here.
 */
function ukPage(path: string, policy: string) {
  const inApp = `${PAUSEAI_UK_FILES}${path === "/" ? "" : path}`;
  return [path, inApp].map((source) => ({
    source,
    missing: NOT_ALLIANCE,
    headers: [{ key: "Permissions-Policy", value: policy }],
  }));
}

/** The Permissions-Policy of a page whose QR code generator reads existing codes with the camera. */
const CAMERA = "camera=(self), microphone=(), geolocation=(), payment=()";

/**
 * The same of one of March to Freeze AI's pages: at its address, by the
 * page's path there and in the app, and at any other, where the page is under
 * its folder.
 */
function alliancePage(path: string, policy: string) {
  const headers = [{ key: "Permissions-Policy", value: policy }];
  return [
    ...ALLIANCE_REQUESTS.map((has) => ({ source: path, has, headers })),
    { source: `${ALLIANCE_FILES}${path}`, headers },
  ];
}

// Third-party origins the site actually depends on. Kept here as one list so
// adding an embed means updating the policy in the same place.
const GA = ["https://www.googletagmanager.com", "https://www.google-analytics.com"];
const GA_COLLECT = [
  ...GA,
  "https://analytics.google.com",
  "https://*.analytics.google.com",
  "https://*.google-analytics.com",
];
// Google Ads conversion / remarketing tags, loaded through the GTM container
// (see components/layout/CookieConsent.tsx). The container is edited outside this repo,
// so this is the usual set for Ads tags; tune it from CSP reports.
const GOOGLE_ADS = [
  "https://www.googleadservices.com",
  "https://googleads.g.doubleclick.net",
  "https://www.google.com",
  "https://www.google.co.uk",
];

// Where violation reports are sent. Relative, so reports stay in whatever
// environment produced them — a deploy preview reports to itself, not to
// production. app/api/csp-report handles both wire formats.
const REPORT_PATH = "/api/csp-report";
// Reporting-Endpoints (the report-to directive) needs an absolute URL, which we
// only know for certain in production. Netlify sets URL to the site's address.
const REPORT_ORIGIN = process.env.URL ?? (process.env.NODE_ENV === "production" ? "https://pauseai.uk" : null);

// Shipped as Content-Security-Policy-Report-Only: violations are reported
// without breaking anything, so the allowlist can be proven against real
// traffic before it's enforced. Switch the header name in securityHeaders() to
// enforce.
//
// 'unsafe-inline' in script-src is required while this is report-only: Next
// emits inline bootstrap/hydration scripts, and nonces need a per-request
// (dynamic) response, which this mostly-static site doesn't have. Enforcing
// the policy with 'unsafe-inline' still present would buy little against XSS,
// so treat nonces as a prerequisite for flipping this to enforcing.
// Cloudflare Turnstile, the anti-spam check on the forms that keep what
// they're sent: its script, the frame it draws the widget in, and the
// requests it makes.
const TURNSTILE = "https://challenges.cloudflare.com";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${[...GA, "https://www.googleadservices.com", "https://googleads.g.doubleclick.net", "https://tally.so", TURNSTILE].join(" ")}`,
  "style-src 'self' 'unsafe-inline'",
  // Every font is this site's own (styles/tokens.css), so no font CDN.
  "font-src 'self' data:",
  // blob:/data: cover next/image; EVENT_IMAGE_HOSTS are the Luma event covers, POLITICIAN_PHOTO_HOSTS politicians'
  // photos on their bodies' sites. next/image serves both from this site, but they're listed in case it doesn't.
  `img-src 'self' data: blob: ${[...[...EVENT_IMAGE_HOSTS, ...POLITICIAN_PHOTO_HOSTS].map((host) => `https://${host}`), ...GA, ...GOOGLE_ADS].join(" ")}`,
  `connect-src 'self' ${[...GA_COLLECT, ...GOOGLE_ADS, TURNSTILE].join(" ")}`,
  // The MP-email and onboarding embeds, the Tally story form, and Turnstile's
  // widget. Google's tags, once someone accepts cookies, frame
  // www.googletagmanager.com and td.doubleclick.net themselves.
  `frame-src https://pauseai.info https://tally.so https://www.googletagmanager.com https://td.doubleclick.net ${TURNSTILE}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  // report-uri is deprecated but still the only one Firefox and Safari honour;
  // report-to is the replacement, and Chrome prefers it when both are present.
  `report-uri ${REPORT_PATH}`,
  ...(REPORT_ORIGIN ? ["report-to csp-endpoint"] : []),
].join("; ");

// March to Freeze AI's page loads nothing from anywhere but its own address,
// but for Turnstile, its form's anti-spam check.
const allianceContentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${TURNSTILE}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  `connect-src 'self' ${TURNSTILE}`,
  `frame-src ${TURNSTILE}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  `report-uri ${REPORT_PATH}`,
  ...(REPORT_ORIGIN ? ["report-to csp-endpoint"] : []),
].join("; ");

/** PauseAI UK's headers, or with `alliance` March to Freeze AI's: its own policy, reported to its own address. */
function securityHeaders(alliance = false) {
  return [
    // Enforced. X-Frame-Options is what actually blocks framing today, since
    // frame-ancestors above is only being reported on.
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
    // Report-only for now — see the note above contentSecurityPolicy.
    {
      key: "Content-Security-Policy-Report-Only",
      value: alliance ? allianceContentSecurityPolicy : contentSecurityPolicy,
    },
    // Defines the group the report-to directive above refers to. Omitted when
    // we can't build an absolute URL, in which case report-uri carries it.
    ...(REPORT_ORIGIN
      ? [
          {
            key: "Reporting-Endpoints",
            value: `csp-endpoint="${alliance ? ALLIANCE_ORIGIN : REPORT_ORIGIN}${REPORT_PATH}"`,
          },
        ]
      : []),
  ];
}

const nextConfig: NextConfig = {
  // Where the build goes. `npm run serve` gives its next dev a folder of its own, NEXT_DIST_DIR, so it
  // clashes with neither the checkout's own next dev nor a storyboard's build (scripts/serve.mjs).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // CI's storyboard builds skip the types, which its own job checks beside
  // them (.github/workflows/ci.yml); every other build checks them.
  typescript: {
    ignoreBuildErrors: process.env.SKIP_BUILD_TYPES === "1",
    // A served branch's build has a tsconfig of its own, with the route types it writes, so they're in no other
    // build's type check, which would fail on them once a route has moved.
    ...(process.env.NEXT_DIST_DIR && { tsconfigPath: "tsconfig.serve.json" }),
  },
  env: {
    // Whether this is a build on fixture data, for code that runs in the
    // browser as well as on the server (lib/organisations.ts).
    FIXTURE_BUILD: process.env.DATA_FIXTURES === "1" ? "1" : "",
    // Where a fixture build serves each organisation but the first, an
    // address each, as JSON by the organisation's own host
    // (lib/server/fixtures/fixture-env.mjs); read as FIXTURE_ORIGINS in lib/organisations.ts.
    FIXTURE_ORIGINS: process.env.FIXTURE_ORIGINS ?? "",
    // Netlify's deploy context ("production", "deploy-preview", ...), fixed
    // at build time. Outside production, letters go only to the test MP
    // (app/api/email-your-mp/letters/mp-letters.server.ts).
    DEPLOY_CONTEXT: process.env.CONTEXT ?? "local",
    // This deploy's own address, from Netlify: in production the site's main
    // domain, pauseai.uk. Read only by a Site (lib/site-url.server.ts), for every
    // link in an email and every redirect. A fixture build is told the
    // address it's served at (FIXTURE_ORIGIN, lib/server/fixtures/fixture-env.mjs), so its
    // links are whole as the live site's are; any other local build has none.
    SITE_ORIGIN:
      process.env.FIXTURE_ORIGIN ||
      ((process.env.CONTEXT === "production" ? process.env.URL : process.env.DEPLOY_PRIME_URL) ?? ""),
  },
  experimental: {
    // forbidden(), so a staff page someone can't open says so at its own
    // address (requireStaff() in lib/accounts/auth.server.ts).
    authInterrupts: true,
    // An address no page has gets app/global-not-found.tsx, PauseAI UK's 404,
    // which Next doesn't send with every page as it would a root
    // not-found.tsx, so March to Freeze AI's pages carry none of it.
    globalNotFound: true,
    // A file attached to a mailing comes in a Server Action's request, up to
    // MAX_ATTACHMENT_BYTES (lib/mailings/attachments.ts) and the form around it.
    serverActions: { bodySizeLimit: "5mb" },
    // A page's styles come in its HTML rather than as files it then has to
    // ask for, so a first visit paints a round trip sooner.
    inlineCss: true,
    // And they're the styles of what the page uses. Left to itself the build
    // gathers the site's styles into a few files shared between pages, to
    // save requests, and the home page carried the component gallery's with
    // its own. In the HTML there are no requests to save, so a file of styles
    // costs nothing to keep apart (`requestCost`).
    cssChunking: { type: "graph", requestCost: 0 },
  },
  // The PDFs attached to letters, read from disk when one is sent.
  outputFileTracingIncludes: {
    "/api/email-your-mp/letters": ["./public/pauseai-uk/pdfs/*.pdf"],
  },
  async headers() {
    return [
      { source: "/:path*", missing: NOT_ALLIANCE, headers: securityHeaders() },
      ...ALLIANCE_REQUESTS.map((has) => ({ source: "/:path*", has, headers: securityHeaders(true) })),
      // Each site's QR tool reads existing codes with the camera. Listed after
      // the site-wide headers so it overrides their camera=() for this page only.
      ...ukPage("/tools/qr", CAMERA),
      ...alliancePage("/tools/qr", CAMERA),
      // The home page's events band finds events near the visitor's location
      // when they ask it to, so the home page alone may ask for it.
      ...ukPage("/", "camera=(), microphone=(), geolocation=(self), payment=()"),
      // A storyboard build names the checkout it was built from
      // (scripts/serve-fixture.mjs), so a run from another checkout refuses it
      // (tests/storyboard/global-setup.ts), and the tree, so a run in its own
      // checkout stops it once the code has changed (scripts/fixture-server.mjs).
      ...(process.env.FIXTURE_CHECKOUT
        ? [
            {
              source: "/:path*",
              headers: [
                { key: CHECKOUT_HEADER, value: process.env.FIXTURE_CHECKOUT },
                { key: TREE_HEADER, value: process.env.FIXTURE_TREE ?? "" },
              ],
            },
          ]
        : []),
    ];
  },
  images: {
    // Luma event cover images (components/events/EventList.tsx), and politicians' photos on their bodies' sites
    // (PoliticianDetails).
    remotePatterns: [...EVENT_IMAGE_HOSTS, ...POLITICIAN_PHOTO_HOSTS].map((hostname) => ({
      protocol: "https" as const,
      hostname,
    })),
  },
};

export default nextConfig;
