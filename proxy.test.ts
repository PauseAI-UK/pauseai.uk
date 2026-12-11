import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
// Next 16.3.2 still exports this under its Middleware name, though its docs
// call it unstable_doesProxyMatch.
import { getRewrittenUrl, isRewrite, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import {
  STAFF_IMAGES,
  TREATY_FILES,
  TREATY_HOST_PATTERN,
  TREATY_HOSTS,
  TREATY_IMAGES,
  TREATY_PATH,
  TREATY_REGISTER_PATH,
} from "@/lib/site-hosts";
import type { Organisation } from "@/lib/organisations";
import { config, proxy } from "./proxy";

// Whether every organisation has staff pages, as AI Treaty Now has only in a build on fixture data.
const staffPages = vi.hoisted(() => ({ everywhere: false }));
vi.mock("@/lib/organisations", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/organisations")>();
  return {
    ...actual,
    hasStaffPages: (organisation: Organisation) => staffPages.everywhere || actual.hasStaffPages(organisation),
  };
});

/** A request with no Host, as a test's or a local server's that isn't either site's: both sites' pages. */
function visit(path: string, cookie?: string) {
  return proxy(new NextRequest(`https://pauseai.uk${path}`, { headers: cookie ? { cookie } : {} }));
}

/** A request to `host`, as the CDN passes it on. */
function visitAt(host: string, path: string) {
  return proxy(new NextRequest(`https://${host}${path}`, { headers: { host } }));
}

/** Where a request was rewritten to, as a path and search, or null if it was let through. */
function rewrittenTo(res: NextResponse): string | null {
  if (!isRewrite(res)) return res.headers.get("x-middleware-next") === "1" ? null : "neither";
  const url = new URL(getRewrittenUrl(res)!);
  return url.pathname + url.search;
}

beforeEach(() => vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk"));
afterEach(() => {
  vi.unstubAllEnvs();
  staffPages.everywhere = false;
});

describe("proxy", () => {
  it("runs on /staff, the treaty's page and pictures, and every address of AI Treaty Now's, and nowhere else", () => {
    const matches = (url: string, host = "pauseai.uk") =>
      unstable_doesMiddlewareMatch({ config, url, headers: { host } });
    expect(matches("/staff")).toBe(true);
    expect(matches("/staff/politicians/people/1")).toBe(true);
    expect(matches("/staff/api/logout")).toBe(true);
    expect(matches(TREATY_PATH)).toBe(true);
    expect(matches(`${TREATY_PATH}/robots.txt`)).toBe(true);
    expect(matches(`${TREATY_IMAGES}/logo/AI-Treaty-Now-Wide-Logo.svg`)).toBe(true);
    for (const host of TREATY_HOSTS) {
      expect(matches("/", host)).toBe(true);
      expect(matches("/donate", host)).toBe(true);
      expect(matches("/pauseai-uk/images/march-signup/hero-march.jpg", host)).toBe(true);
    }
    expect(matches("/")).toBe(false);
    expect(matches("/campaigns")).toBe(false);
    expect(matches("/staffing")).toBe(false);
    expect(matches("/pauseai-uk/images/march-signup/hero-march.jpg")).toBe(false);
    expect(matches("/", "notaitreaty.now")).toBe(false);
    // A request that says which organisation's address a fixture build should answer it as.
    expect(
      unstable_doesMiddlewareMatch({
        config,
        url: "/",
        headers: { host: "localhost", [FIXTURE_HOST_HEADER]: "aitreaty.now" },
      }),
    ).toBe(true);
  });

  it("matches AI Treaty Now's hosts with the pattern lib/site-hosts.ts gives next.config.ts, and its paths with its constants", () => {
    const [, page, files, treaty, fixture] = config.matcher;
    expect(treaty).toEqual({ source: "/:path*", has: [{ type: "host", value: TREATY_HOST_PATTERN }] });
    expect(fixture).toEqual({ source: "/:path*", has: [{ type: "header", key: FIXTURE_HOST_HEADER }] });
    expect(page).toBe(`${TREATY_PATH}/:path*`);
    expect(files).toBe(`${TREATY_FILES}/:path*`);
  });

  it("sends staff pages without a session cookie to the login page, to come back to once logged in", () => {
    const res = visit("/staff/politicians/people/1?tab=x");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://pauseai.uk/staff/login?next=%2Fstaff%2Fpoliticians%2Fpeople%2F1%3Ftab%3Dx",
    );
    expect(visit("/staff").headers.get("location")).toBe("https://pauseai.uk/staff/login");
  });

  it("answers staff API routes without a session cookie with 401", async () => {
    const res = visit("/staff/api/logout");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Not logged in" });
  });

  it("lets through the login steps, and anyone with a session cookie for requireStaff() to check", () => {
    for (const path of [
      "/staff/login",
      "/staff/api/google/start",
      "/staff/api/google/callback",
      "/staff/api/google/handoff",
      "/staff/api/local-login",
    ]) {
      expect(visit(path).headers.get("x-middleware-next")).toBe("1");
    }
    expect(visit("/staff", "staff_session=anything").headers.get("x-middleware-next")).toBe("1");
  });

  it("tells requireStaff() the page asked for, in case the session has ended", () => {
    const res = visit("/staff/supporters/campaigns/letters?page=2", "staff_session=anything");
    expect(res.headers.get("x-middleware-request-x-staff-path")).toBe("/staff/supporters/campaigns/letters?page=2");
  });

  it("renews a kept session's cookies for another 30 days on every request, and leaves a browser session's alone", () => {
    const kept = visit("/staff/supporters/campaigns/letters", "staff_session=tok; staff_keep=1");
    expect(kept.headers.get("x-middleware-next")).toBe("1");
    const cookies = kept.headers.getSetCookie();
    expect(cookies.find((c) => c.startsWith("staff_session="))).toMatch(
      /^staff_session=tok; Path=\/staff; .*Max-Age=2592000/,
    );
    expect(cookies.find((c) => c.startsWith("staff_keep="))).toMatch(/Max-Age=2592000/);
    expect(visit("/staff/supporters/campaigns/letters", "staff_session=tok").headers.getSetCookie()).toEqual([]);
  });
});

describe("proxy, by the site a request is for", () => {
  it("sends a request to an organisation's other address to the same path at its own, before anything else answers it", () => {
    for (const [host, path, to] of [
      ["www.aitreaty.now", "/", "https://aitreaty.now/"],
      ["www.aitreaty.now", "/about", "https://aitreaty.now/about"],
      ["www.aitreaty.now", "/robots.txt?a=1", "https://aitreaty.now/robots.txt?a=1"],
      ["www.aitreaty.now", "/staff/supporters/people", "https://aitreaty.now/staff/supporters/people"],
      ["www.pauseai.uk", "/staff", "https://pauseai.uk/staff"],
      ["www.pauseai.uk", TREATY_PATH, `https://pauseai.uk${TREATY_PATH}`],
    ]) {
      const res = visitAt(host, path);
      expect(res.status).toBe(308);
      expect(res.headers.get("location")).toBe(to);
    }
    expect(visitAt("aitreaty.now", "/").headers.get("location")).toBeNull();
  });

  it("serves AI Treaty Now's page at its root, keeping the query, and its own robots.txt, sitemap and icon", () => {
    const at = (path: string) => rewrittenTo(visitAt("aitreaty.now", path));
    expect(at("/")).toBe(TREATY_PATH);
    expect(at("/?_rsc=abc")).toBe(`${TREATY_PATH}?_rsc=abc`);
    expect(at("/robots.txt")).toBe(`${TREATY_PATH}/robots.txt`);
    expect(at("/sitemap.xml")).toBe(`${TREATY_PATH}/sitemap.xml`);
    expect(at("/favicon.ico")).toBe(`${TREATY_IMAGES}/favicon/favicon.ico`);
  });

  it("lets AI Treaty Now's page load its pictures, the build's scripts and the fonts, send its form, and report from the browser", () => {
    for (const path of [
      `${TREATY_IMAGES}/hero/hero-march.jpg`,
      "/_next/static/chunks/main.js",
      "/fonts/inter-latin-wght-normal.woff2",
      TREATY_REGISTER_PATH,
      "/api/browser-error",
      "/api/csp-report",
    ]) {
      expect(rewrittenTo(visitAt("aitreaty.now", path))).toBeNull();
    }
  });

  it("answers anything else under AI Treaty Now's address with its own 404, PauseAI UK's pages and pictures, and the treaty's page's address in the app, among them", () => {
    for (const path of [
      "/donate",
      "/staff",
      "/staff/api/logout",
      "/api/march/register",
      "/pauseai-uk/images/march-signup/hero-march.jpg",
      "/_next/image?url=%2Fpauseai-uk%2Fimages%2Fmarch-signup%2Fhero-march.jpg&w=640&q=75",
      "/_next/image",
      `/_next/image?url=${encodeURIComponent(`${TREATY_IMAGES}/hero/hero-march.jpg`)}&w=640&q=75`,
      "/pauseai-uk/images/favicon/favicon.svg",
      `${STAFF_IMAGES}/luma.png`,
      TREATY_PATH,
      `${TREATY_PATH}/robots.txt`,
    ]) {
      expect(rewrittenTo(visitAt("aitreaty.now", path))?.split("?")[0]).toBe(`${TREATY_PATH}/missing`);
    }
  });

  it("gives an organisation's address the staff check once it has staff pages, sending the login to its own address", () => {
    staffPages.everywhere = true;
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    const res = visitAt("aitreaty.now", "/staff/supporters/people");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://aitreaty.now/staff/login?next=%2Fstaff%2Fsupporters%2Fpeople");
    // The pictures every organisation's staff pages show, as they are and resized, and no other resized.
    expect(rewrittenTo(visitAt("aitreaty.now", `${STAFF_IMAGES}/luma.png`))).toBeNull();
    const resized = (picture: string) => `/_next/image?url=${encodeURIComponent(picture)}&w=48&q=75`;
    expect(rewrittenTo(visitAt("aitreaty.now", resized(`${STAFF_IMAGES}/luma.png`)))).toBeNull();
    expect(
      rewrittenTo(visitAt("aitreaty.now", resized("/pauseai-uk/images/march-signup/hero-march.jpg")))?.split("?")[0],
    ).toBe(`${TREATY_PATH}/missing`);
    expect(rewrittenTo(visitAt("aitreaty.now", "/_next/image"))).toBe(`${TREATY_PATH}/missing`);
    // Its other pages are as they were.
    expect(rewrittenTo(visitAt("aitreaty.now", "/donate"))).toBe(`${TREATY_PATH}/missing`);
    expect(rewrittenTo(visitAt("aitreaty.now", "/"))).toBe(TREATY_PATH);
  });

  it("answers the treaty's page, files and pictures under PauseAI UK's address with its 404, not a redirect", () => {
    for (const path of [
      TREATY_PATH,
      `${TREATY_PATH}/robots.txt`,
      TREATY_REGISTER_PATH,
      `${TREATY_IMAGES}/logo/AI-Treaty-Now-Wide-Logo.svg`,
    ]) {
      const res = visitAt("pauseai.uk", path);
      expect(res.headers.get("location")).toBeNull();
      expect(rewrittenTo(res)).toBe("/_no-page");
    }
  });

  it("leaves PauseAI UK's own pages under its address, and both sites' pages under any other, to the staff check", () => {
    expect(rewrittenTo(visitAt("pauseai.uk", "/march-for-an-ai-treaty-2"))).toBeNull();
    expect(visitAt("pauseai.uk", "/staff").status).toBe(307);
    expect(rewrittenTo(visitAt("deploy-preview-1--pauseaiuk.netlify.app", TREATY_PATH))).toBeNull();
    expect(rewrittenTo(visitAt("localhost:3000", `${TREATY_IMAGES}/hero/hero-march.jpg`))).toBeNull();
  });
});
