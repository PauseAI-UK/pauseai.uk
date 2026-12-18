import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
// Next 16.3.2 still exports this under its Middleware name, though its docs
// call it unstable_doesProxyMatch.
import { getRewrittenUrl, isRewrite, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import { STAFF_IMAGES, ALLIANCE_FILES, ALLIANCE_IMAGES } from "@/lib/site-hosts";
import { config, proxy } from "./proxy";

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
});

describe("proxy", () => {
  it("runs on every address but the build's files, the fonts, the staff pages' pictures, each organisation's files and Netlify's functions", () => {
    const matches = (url: string, host = "pauseai.uk") =>
      unstable_doesMiddlewareMatch({ config, url, headers: { host } });
    for (const host of ["pauseai.uk", "marchtofreeze.ai", "www.marchtofreeze.ai", "localhost"]) {
      for (const path of ["/", "/donate", "/staff", "/staff/api/logout", "/api/march/register", "/favicon.ico"]) {
        expect(matches(path, host)).toBe(true);
      }
      expect(matches("/safeai-us", host)).toBe(true);
      expect(matches("/pauseai-uk/opengraph-image", host)).toBe(true);
      for (const path of [
        "/_next/static/chunks/main.js",
        "/_next/image?url=%2Fpauseai-uk%2Fimages%2Flogo.svg&w=64&q=75",
        "/fonts/inter.woff2",
        `${STAFF_IMAGES}/luma.png`,
        "/pauseai-uk/images/march-signup/hero-march.jpg",
        `${ALLIANCE_IMAGES}/hero/hero-march.jpg`,
        "/pauseai-uk/pdfs/Donor-Prospectus.pdf",
        "/.netlify/functions/run-job-background",
      ]) {
        expect(matches(path, host)).toBe(false);
      }
    }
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
    const res = visit("/staff/supporters/people?page=2", "staff_session=anything");
    expect(res.headers.get("x-middleware-request-x-staff-path")).toBe("/staff/supporters/people?page=2");
  });

  it("renews a kept session's cookies for another 30 days on every request, and leaves a browser session's alone", () => {
    const kept = visit("/staff/supporters/people", "staff_session=tok; staff_keep=1");
    expect(kept.headers.get("x-middleware-next")).toBe("1");
    const cookies = kept.headers.getSetCookie();
    expect(cookies.find((c) => c.startsWith("staff_session="))).toMatch(
      /^staff_session=tok; Path=\/staff; .*Max-Age=2592000/,
    );
    expect(cookies.find((c) => c.startsWith("staff_keep="))).toMatch(/Max-Age=2592000/);
    expect(visit("/staff/supporters/people", "staff_session=tok").headers.getSetCookie()).toEqual([]);
  });
});

describe("proxy, by the organisation a request is for", () => {
  it("sends a request to an organisation's other address to the same path at its own, before anything else answers it", () => {
    for (const [host, path, to] of [
      ["www.marchtofreeze.ai", "/", "https://marchtofreeze.ai/"],
      ["www.marchtofreeze.ai", "/about", "https://marchtofreeze.ai/about"],
      ["www.marchtofreeze.ai", "/robots.txt?a=1", "https://marchtofreeze.ai/robots.txt?a=1"],
      ["www.marchtofreeze.ai", "/staff/supporters/people", "https://marchtofreeze.ai/staff/supporters/people"],
      ["www.pauseai.uk", "/staff", "https://pauseai.uk/staff"],
      ["www.pauseai.uk", "/stories", "https://pauseai.uk/stories"],
    ]) {
      const res = visitAt(host, path);
      expect(res.status).toBe(308);
      expect(res.headers.get("location")).toBe(to);
    }
    expect(visitAt("marchtofreeze.ai", "/").headers.get("location")).toBeNull();
  });

  it("answers what every address serves at an organisation's other address, where an email sent from that address, or a service set up with it, still asks, and may follow no redirect", () => {
    for (const host of ["marchtofreezeai.org", "www.marchtofreeze.ai", "www.pauseai.uk"]) {
      for (const path of [
        "/api/unsubscribe?token=abc",
        "/api/postmark/bounce",
        "/api/luma/webhook",
        "/api/health/technical/database-and-jobs",
      ]) {
        const res = visitAt(host, path);
        expect(res.headers.get("location")).toBeNull();
        expect(rewrittenTo(res)).toBeNull();
      }
    }
  });

  it("puts each organisation's pages, and its robots.txt, sitemap and icon, into its folder, keeping the query", () => {
    for (const [host, folder] of [
      ["pauseai.uk", "/pauseai-uk"],
      ["marchtofreeze.ai", "/safeai-us"],
    ]) {
      expect(rewrittenTo(visitAt(host, "/"))).toBe(folder);
      expect(rewrittenTo(visitAt(host, "/?_rsc=abc"))).toBe(`${folder}?_rsc=abc`);
      expect(rewrittenTo(visitAt(host, "/donate"))).toBe(`${folder}/donate`);
      expect(rewrittenTo(visitAt(host, "/robots.txt"))).toBe(`${folder}/robots.txt`);
      expect(rewrittenTo(visitAt(host, "/sitemap.xml"))).toBe(`${folder}/sitemap.xml`);
      expect(rewrittenTo(visitAt(host, "/favicon.ico"))).toBe(`${folder}/images/favicon/favicon.ico`);
    }
    expect(rewrittenTo(visitAt("marchtofreeze.ai", "/register"))).toBe("/safeai-us/register");
  });

  it("answers its redirects from the address as it was asked for, before putting it into the folder", () => {
    const res = visitAt("pauseai.uk", "/march?utm_source=flyer");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://pauseai.uk/demonstrations/march-against-ai-extinction-apr-27?utm_source=flyer",
    );
    expect(visitAt("pauseai.uk", "/stories/jane").status).toBe(308);
    expect(visitAt("pauseai.uk", "/stories/jane").headers.get("location")).toBe("https://pauseai.uk/people/jane");
    // Safe AI Alliance US has none of PauseAI UK's, so its /march is an address it hasn't got.
    expect(rewrittenTo(visitAt("marchtofreeze.ai", "/march"))).toBe("/safeai-us/march");
  });

  it("serves what every address shares as it is: the build's files, the fonts and the staff pages' pictures", () => {
    for (const host of ["pauseai.uk", "marchtofreeze.ai"]) {
      for (const path of ["/_next/static/chunks/main.js", "/fonts/inter.woff2", `${STAFF_IMAGES}/luma.png`]) {
        expect(rewrittenTo(visitAt(host, path))).toBeNull();
      }
    }
  });

  it("serves any organisation's folder at its address as an address it hasn't got, its own too, so a page has one address", () => {
    expect(rewrittenTo(visitAt("marchtofreeze.ai", "/safeai-us"))).toBe("/safeai-us/safeai-us");
    expect(rewrittenTo(visitAt("marchtofreeze.ai", "/safeai-us/register"))).toBe("/safeai-us/safeai-us/register");
    expect(rewrittenTo(visitAt("pauseai.uk", "/pauseai-uk/donate"))).toBe("/pauseai-uk/pauseai-uk/donate");
    expect(rewrittenTo(visitAt("marchtofreeze.ai", "/pauseai-uk/donate"))).toBe("/safeai-us/pauseai-uk/donate");
    expect(rewrittenTo(visitAt("pauseai.uk", "/safeai-us"))).toBe("/pauseai-uk/safeai-us");
    expect(rewrittenTo(visitAt("pauseai.uk", `${ALLIANCE_FILES}-not`))).toBe(`/pauseai-uk${ALLIANCE_FILES}-not`);
  });

  it("serves the API at PauseAI UK's address, and at Safe AI Alliance US's only the routes that are no one site's", () => {
    expect(rewrittenTo(visitAt("pauseai.uk", "/api/march/register"))).toBeNull();
    const everyAddress = [
      "/api/browser-error",
      "/api/csp-report",
      "/api/luma/webhook",
      "/api/health",
      "/api/health/technical/database-and-jobs",
    ];
    for (const path of everyAddress) {
      expect(rewrittenTo(visitAt("marchtofreeze.ai", path))).toBeNull();
      expect(rewrittenTo(visitAt("pauseai.uk", path))).toBeNull();
    }
    expect(rewrittenTo(visitAt("marchtofreeze.ai", "/api/march/register"))).toBe("/safeai-us/api/march/register");
    // Only the route, and those under it, not one whose name starts the same.
    expect(rewrittenTo(visitAt("marchtofreeze.ai", "/api/healthy"))).toBe("/safeai-us/api/healthy");
    expect(rewrittenTo(visitAt("marchtofreeze.ai", "/api/luma/webhooks"))).toBe("/safeai-us/api/luma/webhooks");
  });

  it("gives an organisation's address the staff check where it has staff pages, sending the login to its own address", () => {
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    const res = visitAt("marchtofreeze.ai", "/staff/supporters/people");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://marchtofreeze.ai/staff/login?next=%2Fstaff%2Fsupporters%2Fpeople",
    );
  });

  it("serves every organisation's pages at an address that's none of theirs: each in its folder, PauseAI UK's at the top too", () => {
    for (const host of ["deploy-preview-1--pauseaiuk.netlify.app", "localhost:3000"]) {
      expect(rewrittenTo(visitAt(host, "/donate"))).toBe("/pauseai-uk/donate");
      expect(rewrittenTo(visitAt(host, "/safeai-us"))).toBeNull();
      expect(rewrittenTo(visitAt(host, "/safeai-us/register"))).toBeNull();
      expect(rewrittenTo(visitAt(host, "/pauseai-uk/donate"))).toBeNull();
      expect(visitAt(host, "/staff").status).toBe(307);
    }
  });

  it("answers as the organisation a fixture build's request names, in a fixture build alone", () => {
    const asked = (path: string) =>
      proxy(
        new NextRequest(`http://localhost:4278${path}`, {
          headers: { host: "localhost:4278", [FIXTURE_HOST_HEADER]: "marchtofreeze.ai" },
        }),
      );
    expect(rewrittenTo(asked("/"))).toBe("/pauseai-uk");
  });
});
