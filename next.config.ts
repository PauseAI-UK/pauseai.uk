import type { NextConfig } from "next";
import { EVENT_IMAGE_HOSTS } from "@/lib/event-image-hosts";
import { POLITICIAN_PHOTO_HOSTS } from "@/lib/politicians/photo-hosts";
import { FIRST_CAMPAIGN_SLUG } from "@/lib/content/pauseai-uk/campaigns";
import { MARCH_PATH, MARCH_SHORT_PATH } from "@/lib/content/pauseai-uk/redirect-addresses";
import { CHECKOUT_HEADER, FIXTURE_HOST_HEADER, TREE_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import {
  PAUSEAI_UK_FILES,
  STAFF_IMAGES,
  TREATY_HOST_PATTERN,
  TREATY_IMAGES,
  TREATY_ORIGIN,
  TREATY_WWW_PATTERN,
} from "@/lib/site-hosts";

// AI Treaty Now's addresses (lib/site-hosts.ts), which get their own headers
// and none of PauseAI UK's redirects.
const ON_TREATY = [{ type: "host" as const, value: TREATY_HOST_PATTERN }];

// A build on fixture data answers as an organisation's address when a
// request's header names it (FIXTURE_HOST_HEADER, requestHost() in
// lib/site-hosts.ts): the same headers and redirects there. No other build
// reads the header.
const FIXTURES = process.env.DATA_FIXTURES === "1";
const AS_TREATY = [{ type: "header" as const, key: FIXTURE_HOST_HEADER, value: TREATY_HOST_PATTERN }];
/** The ways a request can be to AI Treaty Now's address: each a condition on its own. */
const TREATY_REQUESTS = FIXTURES ? [ON_TREATY, AS_TREATY] : [ON_TREATY];
/** A request that's to none of them. */
const NOT_TREATY = TREATY_REQUESTS.flat();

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
// Cloudflare Turnstile, the anti-spam check on the Email your MP form: its
// script, the frame it draws the widget in, and the requests it makes.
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
  // widget. GTM's <noscript> iframe is in app/layout.tsx; td.doubleclick.net
  // is used by Ads tags in the container.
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

// AI Treaty Now's page loads nothing from anywhere but its own address.
const treatyContentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  `report-uri ${REPORT_PATH}`,
  ...(REPORT_ORIGIN ? ["report-to csp-endpoint"] : []),
].join("; ");

/** PauseAI UK's headers, or with `treaty` AI Treaty Now's: its own policy, reported to its own address. */
function securityHeaders(treaty = false) {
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
      value: treaty ? treatyContentSecurityPolicy : contentSecurityPolicy,
    },
    // Defines the group the report-to directive above refers to. Omitted when
    // we can't build an absolute URL, in which case report-uri carries it.
    ...(REPORT_ORIGIN
      ? [
          {
            key: "Reporting-Endpoints",
            value: `csp-endpoint="${treaty ? TREATY_ORIGIN : REPORT_ORIGIN}${REPORT_PATH}"`,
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
  typescript: { ignoreBuildErrors: process.env.SKIP_BUILD_TYPES === "1" },
  env: {
    // Whether this is a build on fixture data, for code that runs in the
    // browser as well as on the server (lib/organisations.ts).
    FIXTURE_BUILD: process.env.DATA_FIXTURES === "1" ? "1" : "",
    // Netlify's deploy context ("production", "deploy-preview", ...), fixed
    // at build time. Outside production, letters go only to the test MP
    // (app/api/email-your-mp/letters/mp-letters.server.ts).
    DEPLOY_CONTEXT: process.env.CONTEXT ?? "local",
    // This deploy's own address, from Netlify: in production the site's main
    // domain, pauseai.uk. Read only by siteUrl() (lib/site-url.server.ts), for every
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
    // not-found.tsx, so AI Treaty Now's pages carry none of it.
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
      { source: "/:path*", missing: NOT_TREATY, headers: securityHeaders() },
      ...TREATY_REQUESTS.map((has) => ({ source: "/:path*", has, headers: securityHeaders(true) })),
      // The QR tool reads existing codes with the camera. Listed last so it
      // overrides the site-wide camera=() for this page only.
      {
        source: "/tools/qr",
        missing: NOT_TREATY,
        headers: [{ key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" }],
      },
      // The home page's events band finds events near the visitor's location
      // when they ask it to, so the home page alone may ask for it.
      {
        source: "/",
        missing: NOT_TREATY,
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" }],
      },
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
  // AI Treaty Now's www address to its bare one, then the files' old
  // addresses at every site's address, then PauseAI UK's redirects, none of
  // them under AI Treaty Now's addresses. The first that matches an address
  // is the one it takes. Redirects here come before proxy.ts, which would
  // otherwise answer the www address as the treaty's and change its path.
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host" as const, value: TREATY_WWW_PATTERN }],
        destination: `${TREATY_ORIGIN}/:path*`,
        permanent: true,
      },
      ...fileRedirects,
      ...ukRedirects.map((redirect) => ({ ...redirect, missing: NOT_TREATY })),
    ];
  },
};

// Files were in public/ by kind before each organisation had one folder
// there: AI Treaty Now's pictures at /images/ai-treaty-now/…, which its
// live page and its link previews gave out, and the staff pages' at
// /images/staff/…. Each keeps working, at the same file where it is now.
const fileRedirects = [
  { source: "/images/ai-treaty-now/:path*", destination: `${TREATY_IMAGES}/:path*`, permanent: true },
  { source: "/images/staff/:path*", destination: `${STAFF_IMAGES}/:path*`, permanent: true },
];

const ukRedirects = [
  // The stories section moved to /people; shared story permalinks
  // (CopyLinkButton) predate the rename and must keep resolving.
  { source: "/stories", destination: "/people", permanent: true },
  { source: "/stories/:slug", destination: "/people/:slug", permanent: true },
  // Email your MP's campaign pages were built at /campaigns-v2 before
  // replacing /campaigns, and links to them were shared while testing.
  { source: "/campaigns-v2", destination: `/campaigns/${FIRST_CAMPAIGN_SLUG}`, permanent: true },
  { source: "/campaigns-v2/:path*", destination: "/campaigns/:path*", permanent: true },
  // PauseCon UK 2027 was announced as PauseCon London 2027, at
  // /pausecon-london-2027: links to its page and sign-up form were shared,
  // nights links emailed, and its form posts to its endpoint from a page
  // loaded before the rename. A 308 keeps the post.
  { source: "/pausecon-london-2027/:path*", destination: "/pausecon-uk-2027/:path*", permanent: true },
  { source: "/api/pausecon-london-2027/:path*", destination: "/api/pausecon-uk-2027/:path*", permanent: true },
  // Folders in a staff page's address with no page of their own.
  { source: "/staff/supporters/campaigns/letters", destination: "/staff/supporters/campaigns", permanent: true },
  {
    source: "/staff/politicians/correspondence/one-off",
    destination: "/staff/politicians/correspondence?type=one-off",
    permanent: true,
  },
  // The Glasgow local group became the Scotland local group.
  { source: "/glasgow", destination: "/scotland", permanent: true },
  // There's no list of demonstrations yet, so /demonstrations goes to the track record,
  // which tells of them. Temporary, so browsers don't remember it once there's a list.
  { source: "/demonstrations", destination: "/track-record", permanent: false },
  // Demonstrations were under /protests, and links to them were shared: each
  // keeps working, at the same page under /demonstrations.
  { source: "/protests", destination: "/track-record", permanent: false },
  { source: "/protests/:path+", destination: "/demonstrations/:path+", permanent: true },
  // /campaigns goes to the first campaign in priority order, which can
  // change, so temporary. Here rather than a page's redirect(): a page
  // that redirects while rendering leaves the site's header and footer
  // with nothing between them for a moment on a client-side navigation.
  { source: "/campaigns", destination: `/campaigns/${FIRST_CAMPAIGN_SLUG}`, permanent: false },
  // The march's short link, keeping its utm_source. Temporary, so it can
  // point to the next march.
  { source: MARCH_SHORT_PATH, destination: MARCH_PATH, permanent: false },
  // The march's name as a link, without the date, the same way.
  { source: "/march-against-ai-extinction", destination: MARCH_PATH, permanent: false },
  // Old backlink used a space instead of a hyphen in the filename.
  // Source matches the raw request path, so the space must stay percent-encoded.
  {
    source: "/pdfs/Donor%20Prospectus.pdf",
    destination: `${PAUSEAI_UK_FILES}/pdfs/Donor-Prospectus.pdf`,
    permanent: true,
  },
  // PauseAI UK's pictures, documents, films and maps were at /images/…,
  // /pdfs/…, /videos/… and /data/…, and its icons at /favicon/…. Those
  // addresses are in emails and letters it sent, in the database, in its
  // feeds and in other sites' pages: each keeps working, at the same file
  // in its folder.
  ...["images", "pdfs", "videos", "data"].map((kind) => ({
    source: `/${kind}/:path*`,
    destination: `${PAUSEAI_UK_FILES}/${kind}/:path*`,
    permanent: true,
  })),
  { source: "/favicon/:path*", destination: `${PAUSEAI_UK_FILES}/images/favicon/:path*`, permanent: true },
  // Malformed crawled URL: destination concatenated onto itself with no separator.
  // Next collapses the request's repeated "//" before matching, so only one
  // slash survives after the colon here.
  {
    source: "/global-ai-sentiment-2026https\\:/pauseai.uk/global-ai-sentiment-2026",
    destination: "/global-ai-sentiment-2026",
    permanent: true,
  },
];

export default nextConfig;
