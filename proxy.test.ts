import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextResponse } from "next/server";
// Next 16.3.2 still exports this under its Middleware name, though its docs
// call it unstable_doesProxyMatch.
import { getRewrittenUrl, isRewrite, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import { STAFF_IMAGES, TREATY_FILES, TREATY_IMAGES } from "@/lib/site-hosts";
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
  it("runs on every address but the build's files, the fonts, the staff pages' pictures and each organisation's files", () => {
    const matches = (url: string, host = "pauseai.uk") =>
      unstable_doesMiddlewareMatch({ config, url, headers: { host } });
    for (const host of ["pauseai.uk", "aitreaty.now", "www.aitreaty.now", "localhost"]) {
      for (const path of ["/", "/donate", "/staff", "/staff/api/logout", "/api/march/register", "/favicon.ico"]) {
        expect(matches(path, host)).toBe(true);
      }
      expect(matches("/ai-treaty-now", host)).toBe(true);
      expect(matches("/pauseai-uk/opengraph-image", host)).toBe(true);
      for (const path of [
        "/_next/static/chunks/main.js",
        "/_next/image?url=%2Fpauseai-uk%2Fimages%2Flogo.svg&w=64&q=75",
        "/fonts/inter.woff2",
        `${STAFF_IMAGES}/luma.png`,
        "/pauseai-uk/images/march-signup/hero-march.jpg",
        `${TREATY_IMAGES}/hero/hero-march.jpg`,
        "/pauseai-uk/pdfs/Donor-Prospectus.pdf",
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
      ["www.aitreaty.now", "/", "https://aitreaty.now/"],
      ["www.aitreaty.now", "/about", "https://aitreaty.now/about"],
      ["www.aitreaty.now", "/robots.txt?a=1", "https://aitreaty.now/robots.txt?a=1"],
      ["www.aitreaty.now", "/staff/supporters/people", "https://aitreaty.now/staff/supporters/people"],
      ["www.pauseai.uk", "/staff", "https://pauseai.uk/staff"],
      ["www.pauseai.uk", "/stories", "https://pauseai.uk/stories"],
    ]) {
      const res = visitAt(host, path);
      expect(res.status).toBe(308);
      expect(res.headers.get("location")).toBe(to);
    }
    expect(visitAt("aitreaty.now", "/").headers.get("location")).toBeNull();
  });

  it("puts each organisation's pages, and its robots.txt, sitemap and icon, into its folder, keeping the query", () => {
    for (const [host, folder] of [
      ["pauseai.uk", "/pauseai-uk"],
      ["aitreaty.now", "/ai-treaty-now"],
    ]) {
      expect(rewrittenTo(visitAt(host, "/"))).toBe(folder);
      expect(rewrittenTo(visitAt(host, "/?_rsc=abc"))).toBe(`${folder}?_rsc=abc`);
      expect(rewrittenTo(visitAt(host, "/donate"))).toBe(`${folder}/donate`);
      expect(rewrittenTo(visitAt(host, "/robots.txt"))).toBe(`${folder}/robots.txt`);
      expect(rewrittenTo(visitAt(host, "/sitemap.xml"))).toBe(`${folder}/sitemap.xml`);
      expect(rewrittenTo(visitAt(host, "/favicon.ico"))).toBe(`${folder}/images/favicon/favicon.ico`);
    }
    expect(rewrittenTo(visitAt("aitreaty.now", "/register"))).toBe("/ai-treaty-now/register");
  });

  it("answers its redirects from the address as it was asked for, before putting it into the folder", () => {
    const res = visitAt("pauseai.uk", "/march?utm_source=flyer");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe(
      "https://pauseai.uk/demonstrations/march-against-ai-extinction-apr-27?utm_source=flyer",
    );
    expect(visitAt("pauseai.uk", "/stories/jane").status).toBe(308);
    expect(visitAt("pauseai.uk", "/stories/jane").headers.get("location")).toBe("https://pauseai.uk/people/jane");
    // AI Treaty Now has none of PauseAI UK's, so its /march is an address it hasn't got.
    expect(rewrittenTo(visitAt("aitreaty.now", "/march"))).toBe("/ai-treaty-now/march");
  });

  it("serves what every address shares as it is: the build's files, the fonts and the staff pages' pictures", () => {
    for (const host of ["pauseai.uk", "aitreaty.now"]) {
      for (const path of ["/_next/static/chunks/main.js", "/fonts/inter.woff2", `${STAFF_IMAGES}/luma.png`]) {
        expect(rewrittenTo(visitAt(host, path))).toBeNull();
      }
    }
  });

  it("serves an organisation's own folder as it is, and another's as an address it hasn't got", () => {
    expect(rewrittenTo(visitAt("aitreaty.now", `${TREATY_IMAGES}/hero/hero-march.jpg`))).toBeNull();
    expect(rewrittenTo(visitAt("pauseai.uk", "/pauseai-uk/opengraph-image"))).toBeNull();
    expect(rewrittenTo(visitAt("aitreaty.now", "/pauseai-uk/donate"))).toBe("/ai-treaty-now/pauseai-uk/donate");
    expect(rewrittenTo(visitAt("pauseai.uk", "/ai-treaty-now"))).toBe("/pauseai-uk/ai-treaty-now");
    expect(rewrittenTo(visitAt("pauseai.uk", `${TREATY_FILES}-not`))).toBe(`/pauseai-uk${TREATY_FILES}-not`);
  });

  it("serves the API at PauseAI UK's address, and at AI Treaty Now's only where its browser reports", () => {
    expect(rewrittenTo(visitAt("pauseai.uk", "/api/march/register"))).toBeNull();
    for (const path of ["/api/browser-error", "/api/csp-report"]) {
      expect(rewrittenTo(visitAt("aitreaty.now", path))).toBeNull();
    }
    expect(rewrittenTo(visitAt("aitreaty.now", "/api/march/register"))).toBe("/ai-treaty-now/api/march/register");
  });

  it("gives an organisation's address the staff check once it has staff pages, sending the login to its own address", () => {
    expect(rewrittenTo(visitAt("aitreaty.now", "/staff/supporters/people"))).toBe(
      "/ai-treaty-now/staff/supporters/people",
    );
    staffPages.everywhere = true;
    vi.stubEnv("DEPLOY_CONTEXT", "production");
    const res = visitAt("aitreaty.now", "/staff/supporters/people");
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("https://aitreaty.now/staff/login?next=%2Fstaff%2Fsupporters%2Fpeople");
  });

  it("serves every organisation's pages at an address that's none of theirs: each in its folder, PauseAI UK's at the top too", () => {
    for (const host of ["deploy-preview-1--pauseaiuk.netlify.app", "localhost:3000"]) {
      expect(rewrittenTo(visitAt(host, "/donate"))).toBe("/pauseai-uk/donate");
      expect(rewrittenTo(visitAt(host, "/ai-treaty-now"))).toBeNull();
      expect(rewrittenTo(visitAt(host, "/ai-treaty-now/register"))).toBeNull();
      expect(rewrittenTo(visitAt(host, "/pauseai-uk/donate"))).toBeNull();
      expect(visitAt(host, "/staff").status).toBe(307);
    }
  });

  it("answers as the organisation a fixture build's request names, in a fixture build alone", () => {
    const asked = (path: string) =>
      proxy(
        new NextRequest(`http://localhost:4278${path}`, {
          headers: { host: "localhost:4278", [FIXTURE_HOST_HEADER]: "aitreaty.now" },
        }),
      );
    expect(rewrittenTo(asked("/"))).toBe("/pauseai-uk");
  });
});
