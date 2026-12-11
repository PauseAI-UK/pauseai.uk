import { getRedirectUrl, unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { campaigns } from "@/lib/content/pauseai-uk/email-your-mp";
import { FIXTURE_HOST_HEADER } from "@/lib/server/fixtures/fixture-env.mjs";
import { IMAGE_FOLDERS, ORGANISATION_FOLDERS, TREATY_HOST_PATTERN } from "@/lib/site-hosts";

const ON_TREATY = [{ type: "host", value: TREATY_HOST_PATTERN }];

// next.config.ts reads the environment once, when it's loaded, to decide
// where CSP reports go. Each test loads a fresh copy under a given environment.
async function loadConfig(env: { URL?: string; NODE_ENV?: string; DATA_FIXTURES?: string }) {
  vi.resetModules();
  vi.stubEnv("DATA_FIXTURES", env.DATA_FIXTURES ?? "");
  vi.stubEnv("URL", env.URL ?? "");
  if (env.URL === undefined) delete process.env.URL;
  vi.stubEnv("NODE_ENV", env.NODE_ENV ?? "test");
  return (await import("./next.config")).default;
}

/** PauseAI UK's headers on every page, or with `treaty` AI Treaty Now's. */
async function headersFor(env: { URL?: string; NODE_ENV?: string }, treaty = false) {
  const config = await loadConfig(env);
  const [siteWide, treatyWide] = await config.headers!();
  return Object.fromEntries((treaty ? treatyWide : siteWide).headers.map((h) => [h.key, h.value]));
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("CSP reporting endpoint", () => {
  it("uses Netlify's URL for the absolute report-to endpoint", async () => {
    const headers = await headersFor({ URL: "https://deploy-preview-1--pauseai.netlify.app" });
    expect(headers["Reporting-Endpoints"]).toBe(
      'csp-endpoint="https://deploy-preview-1--pauseai.netlify.app/api/csp-report"',
    );
    expect(headers["Content-Security-Policy-Report-Only"]).toContain("report-to csp-endpoint");
  });

  it("falls back to the live site in a production build without URL", async () => {
    const headers = await headersFor({ NODE_ENV: "production" });
    expect(headers["Reporting-Endpoints"]).toBe('csp-endpoint="https://pauseai.uk/api/csp-report"');
  });

  it("uses only the relative report-uri outside production", async () => {
    const headers = await headersFor({ NODE_ENV: "development" });
    expect(headers["Reporting-Endpoints"]).toBeUndefined();
    expect(headers["Content-Security-Policy-Report-Only"]).toContain("report-uri /api/csp-report");
    expect(headers["Content-Security-Policy-Report-Only"]).not.toContain("report-to");
  });
});

describe("AI Treaty Now's headers", () => {
  it("are on its addresses only, as PauseAI UK's and its pages' own are on every other", async () => {
    const config = await loadConfig({});
    const rules = await config.headers!();
    expect(rules[0]).toMatchObject({ source: "/:path*", missing: ON_TREATY });
    expect(rules[1]).toMatchObject({ source: "/:path*", has: ON_TREATY });
    expect(rules.filter((rule) => rule.source === "/tools/qr" || rule.source === "/")).toEqual([
      expect.objectContaining({ missing: ON_TREATY }),
      expect.objectContaining({ missing: ON_TREATY }),
    ]);
  });

  it("are on a request a header names as its address too, in a build on fixture data alone", async () => {
    const AS_TREATY = [{ type: "header", key: FIXTURE_HOST_HEADER, value: TREATY_HOST_PATTERN }];
    const config = await loadConfig({ DATA_FIXTURES: "1" });
    const rules = await config.headers!();
    expect(rules[0]).toMatchObject({ source: "/:path*", missing: [...ON_TREATY, ...AS_TREATY] });
    expect(rules[1]).toMatchObject({ source: "/:path*", has: ON_TREATY });
    expect(rules[2]).toMatchObject({ source: "/:path*", has: AS_TREATY });
    expect(rules[2].headers).toEqual(rules[1].headers);
    for (const redirect of await config.redirects!()) expect(redirect.missing).toEqual([...ON_TREATY, ...AS_TREATY]);
    expect(config.env).toMatchObject({ FIXTURE_BUILD: "1" });
    expect((await loadConfig({})).env).toMatchObject({ FIXTURE_BUILD: "" });
  });

  it("report to its own address, under a policy of its own that allows nothing from elsewhere", async () => {
    const headers = await headersFor({ URL: "https://pauseai.uk" }, true);
    expect(headers["Reporting-Endpoints"]).toBe('csp-endpoint="https://aitreaty.now/api/csp-report"');
    const policy = headers["Content-Security-Policy-Report-Only"];
    expect(policy).toContain("report-to csp-endpoint");
    expect(policy).not.toMatch(/https:|pauseai/);
    expect(headers["X-Frame-Options"]).toBe("DENY");
  });

  it("report with the relative report-uri alone outside production", async () => {
    const headers = await headersFor({ NODE_ENV: "development" }, true);
    expect(headers["Reporting-Endpoints"]).toBeUndefined();
    expect(headers["Content-Security-Policy-Report-Only"]).not.toContain("report-to");
  });
});

describe("redirects", () => {
  it("are none of them under AI Treaty Now's addresses", async () => {
    const redirects = await (await loadConfig({})).redirects!();
    expect(redirects.length).toBeGreaterThan(0);
    for (const redirect of redirects) expect(redirect.missing).toEqual(ON_TREATY);
  });

  it("keeps old story links, the campaigns-v2 links, PauseCon London 2027's, /campaigns to the first campaign, the Glasgow group's old path, the demonstrations' old /protests paths and malformed backlinks working", async () => {
    const config = await loadConfig({});
    // Each as PauseAI UK has it, without the condition that keeps it off AI Treaty Now.
    const redirects = (await config.redirects!()).map(({ missing: _missing, ...redirect }) => redirect);
    expect(redirects).toContainEqual({ source: "/stories", destination: "/people", permanent: true });
    expect(redirects).toContainEqual({ source: "/stories/:slug", destination: "/people/:slug", permanent: true });
    expect(redirects).toContainEqual({
      source: "/campaigns-v2",
      destination: `/campaigns/${campaigns[0].slug}`,
      permanent: true,
    });
    expect(redirects).toContainEqual({
      source: "/campaigns-v2/:path*",
      destination: "/campaigns/:path*",
      permanent: true,
    });
    for (const path of ["", "/api"]) {
      expect(redirects).toContainEqual({
        source: `${path}/pausecon-london-2027/:path*`,
        destination: `${path}/pausecon-uk-2027/:path*`,
        permanent: true,
      });
    }
    expect(redirects).toContainEqual({ source: "/glasgow", destination: "/scotland", permanent: true });
    expect(redirects).toContainEqual({
      source: "/protests/:path+",
      destination: "/demonstrations/:path+",
      permanent: true,
    });
    expect(redirects.filter((r) => !r.permanent)).toEqual([
      { source: "/demonstrations", destination: "/track-record", permanent: false },
      { source: "/protests", destination: "/track-record", permanent: false },
      { source: "/campaigns", destination: `/campaigns/${campaigns[0].slug}`, permanent: false },
      { source: "/march", destination: "/demonstrations/march-against-ai-extinction-apr-27", permanent: false },
      {
        source: "/march-against-ai-extinction",
        destination: "/demonstrations/march-against-ai-extinction-apr-27",
        permanent: false,
      },
    ]);
  });

  it("sends a file's address with no organisation's folder to the same file in PauseAI UK's, and leaves a folder's own alone", async () => {
    const nextConfig = await loadConfig({});
    const to = async (path: string, host = "pauseai.uk") => {
      const response = await unstable_getResponseFromNextConfig({
        url: `https://${host}${path}`,
        nextConfig,
        headers: { host },
      });
      return response.status === 308 ? new URL(getRedirectUrl(response)!).pathname : response.status;
    };
    expect(await to("/images/logos/Pause-Symbol.svg")).toBe("/images/pauseai-uk/logos/Pause-Symbol.svg");
    expect(await to("/images/bristol-launch.webp")).toBe("/images/pauseai-uk/bristol-launch.webp");
    expect(await to("/images/local-groups/oxford/PauseAI%20Oxford.png")).toBe(
      "/images/pauseai-uk/local-groups/oxford/PauseAI%20Oxford.png",
    );
    // A folder whose name only starts as one of the three does.
    expect(await to("/images/staffing/rota.png")).toBe("/images/pauseai-uk/staffing/rota.png");
    for (const folder of IMAGE_FOLDERS) expect(await to(`/images/${folder}/logo.svg`)).toBe(200);
    expect(IMAGE_FOLDERS).toEqual(["pauseai-uk", "ai-treaty-now", "staff"]);
    // Its documents, films and maps likewise, where the staff pages have no folder.
    expect(await to("/pdfs/Frontier-AI-Open-Letter.pdf")).toBe("/pdfs/pauseai-uk/Frontier-AI-Open-Letter.pdf");
    expect(await to("/pdfs/Donor%20Prospectus.pdf")).toBe("/pdfs/pauseai-uk/Donor-Prospectus.pdf");
    expect(await to("/videos/march.mp4")).toBe("/videos/pauseai-uk/march.mp4");
    expect(await to("/data/map.topo.json")).toBe("/data/pauseai-uk/map.topo.json");
    expect(await to("/pdfs/staff/rota.pdf")).toBe("/pdfs/pauseai-uk/staff/rota.pdf");
    for (const kind of ["pdfs", "videos", "data"]) {
      for (const folder of ORGANISATION_FOLDERS) expect(await to(`/${kind}/${folder}/file`)).toBe(200);
    }
    // And its icons, which are among its pictures.
    expect(await to("/favicon/favicon.svg")).toBe("/images/pauseai-uk/favicon/favicon.svg");
    // AI Treaty Now's address has none of PauseAI UK's pictures, at either address.
    expect(await to("/images/logos/Pause-Symbol.svg", "aitreaty.now")).toBe(200);
  });
});

describe("SITE_ORIGIN, for staff login links", () => {
  async function siteOrigin(env: Record<string, string | undefined>) {
    vi.resetModules();
    for (const [key, value] of Object.entries(env)) {
      vi.stubEnv(key, value ?? "");
      if (value === undefined) delete process.env[key];
    }
    return (await import("./next.config")).default.env!.SITE_ORIGIN;
  }

  it("is the live site's URL in production, and a preview's own address elsewhere on Netlify", async () => {
    expect(
      await siteOrigin({
        CONTEXT: "production",
        URL: "https://pauseai.uk",
        DEPLOY_PRIME_URL: "https://main--pauseai.netlify.app",
      }),
    ).toBe("https://pauseai.uk");
    expect(
      await siteOrigin({
        CONTEXT: "deploy-preview",
        URL: "https://pauseai.uk",
        DEPLOY_PRIME_URL: "https://deploy-preview-1--pauseai.netlify.app",
      }),
    ).toBe("https://deploy-preview-1--pauseai.netlify.app");
  });

  it("is empty for a local build", async () => {
    expect(await siteOrigin({ CONTEXT: undefined, DEPLOY_PRIME_URL: undefined })).toBe("");
  });
});

describe("the checkout and tree a storyboard build names", () => {
  it("are on every response of a build from serve-fixture.mjs, and on no other build's", async () => {
    vi.stubEnv("FIXTURE_CHECKOUT", "/home/jane/pauseai.uk");
    vi.stubEnv("FIXTURE_TREE", "4b825dc642cb6eb9a060e54bf8d69288fbee4904");
    const config = await loadConfig({});
    expect(await config.headers!()).toContainEqual({
      source: "/:path*",
      headers: [
        { key: "X-Fixture-Checkout", value: "/home/jane/pauseai.uk" },
        { key: "X-Fixture-Tree", value: "4b825dc642cb6eb9a060e54bf8d69288fbee4904" },
      ],
    });
    vi.stubEnv("FIXTURE_CHECKOUT", "");
    const names = (await config.headers!()).flatMap((rule) => rule.headers.map((header) => header.key));
    expect(names).not.toContain("X-Fixture-Checkout");
    expect(names).not.toContain("X-Fixture-Tree");
  });

  it("names no tree for a build of a checkout that wasn't told its tree", async () => {
    vi.stubEnv("FIXTURE_CHECKOUT", "/home/jane/pauseai.uk");
    vi.stubEnv("FIXTURE_TREE", undefined);
    const config = await loadConfig({});
    expect(await config.headers!()).toContainEqual({
      source: "/:path*",
      headers: [
        { key: "X-Fixture-Checkout", value: "/home/jane/pauseai.uk" },
        { key: "X-Fixture-Tree", value: "" },
      ],
    });
  });
});
